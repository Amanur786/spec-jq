// L26-paths: path expressions, the builtins path(f), getpath(p), paths and paths(f), and path mode for `.`, `|`, `,`,
// access, slices, iteration, calls, `as` and def. Its row is in DESIGN.md "Leaves"; path mode is DESIGN.md "Path
// mode". A path-mode output is {path, value}: `path` an array of keys (numbers, strings, and {start, end} objects
// for slices), or null when the output is no path of the input. A node kind with no path evaluator follows the
// identity rule (core/eval.js): it runs in value mode and keeps the path only when its output is identical to its
// input. The builtins path/1, getpath/1 and paths/0/1 are gen forms; getpath is a path expression, so it also
// carries a `paths` generator that joins the input's path to the path it is given.

import { evaluate, evaluatePaths } from '../core/eval.js';
import { JqCompileError, JqError } from '../core/errors.js';
import { dumpTrunc } from '../core/dump.js';
import { identical, isObject, newObject, truthy } from '../core/value.js';
import { builtinOf, defineBuiltin, definePaths } from '../core/registry.js';
import { bindPatterns } from '../core/patterns.js';
import { callDefinition, sourceDefinition } from './call.js';
import { entriesOf } from './iterate.js';
import { indexValue } from './access.js';

/** The error of an index, slice or iteration step on a value that is no path of the input. */
function invalidAccess(key, value) {
  return new JqError(`Invalid path expression near attempt to access element ${dumpTrunc(key)} of ${dumpTrunc(value)}`);
}

function invalidIterate(value) {
  return new JqError(`Invalid path expression near attempt to iterate through ${dumpTrunc(value)}`);
}

// --- path evaluators ------------------------------------------------------------------------------------------------

/** The path-mode step of an Index or a Slice: for each key (outermost) and each path of the target (fastest), the
 * key appended to the path; jq's invalid-path error when the target is no path, and the step's own error dropped
 * when the step is optional. */
function* stepPaths(node, pv, env, keys) {
  for (const key of keys) {
    for (const stepped of evaluatePaths(node.target, pv, env)) {
      if (stepped.path === null) throw invalidAccess(key, stepped.value);
      let out;
      try {
        out = indexValue(stepped.value, key);
      } catch (err) {
        if (node.optional && err instanceof JqError) continue;
        throw err;
      }
      yield { path: [...stepped.path, key], value: out };
    }
  }
}

/** The {start, end} object of a `.[from:to]` step, as jq's gen_slice_index builds it (open ends are null). */
function sliceKey(from, to) {
  const slice = newObject();
  slice.start = from;
  slice.end = to;
  return slice;
}

/** The slice keys of a Slice node: each bound runs on the input, the start outermost. */
function* sliceKeys(node, value, env) {
  const froms = node.from === null ? [null] : evaluate(node.from, value, env);
  for (const from of froms) {
    const tos = node.to === null ? [null] : evaluate(node.to, value, env);
    for (const to of tos) yield sliceKey(from, to);
  }
}

definePaths('Identity', function* identityPaths(_node, pv) {
  yield pv;
});

definePaths('Pipe', function* pipePaths(node, pv, env) {
  for (const next of evaluatePaths(node.left, pv, env)) yield* evaluatePaths(node.right, next, env);
});

definePaths('Comma', function* commaPaths(node, pv, env) {
  yield* evaluatePaths(node.left, pv, env);
  yield* evaluatePaths(node.right, pv, env);
});

definePaths('Index', (node, pv, env) => stepPaths(node, pv, env, evaluate(node.key, pv.value, env)));
definePaths('Slice', (node, pv, env) => stepPaths(node, pv, env, sliceKeys(node, pv.value, env)));

definePaths('Iterate', function* iteratePaths(node, pv, env) {
  for (const stepped of evaluatePaths(node.target, pv, env)) {
    if (stepped.path === null) throw invalidIterate(stepped.value);
    let pairs;
    try {
      pairs = entriesOf(stepped.value);
    } catch (err) {
      if (node.optional && err instanceof JqError) continue;
      throw err;
    }
    for (const [key, value] of pairs) yield { path: [...stepped.path, key], value };
  }
});

definePaths('Call', function* callPaths(node, pv, env) {
  const definition = env.getFunc(node.name, node.args.length);
  if (definition !== undefined) {
    yield* callDefinition(definition, node.args, pv.value, env, (bound) => evaluatePaths(definition.body, pv, bound));
    return;
  }
  const builtin = builtinOf(node.name, node.args.length);
  if (builtin === undefined) throw new JqCompileError(`${node.name}/${node.args.length} is not defined`);
  if (builtin.paths !== undefined) {
    yield* builtin.paths(pv, node.args.map((arg) => ({ node: arg, env })), env);
    return;
  }
  if (builtin.body !== undefined) {
    const def = sourceDefinition(builtin);
    yield* callDefinition(def, node.args, pv.value, env, (bound) => evaluatePaths(def.body, pv, bound));
    return;
  }
  for (const value of evaluate(node, pv.value, env)) {
    yield { path: identical(value, pv.value) ? pv.path : null, value };
  }
});

definePaths('FuncDef', function* funcDefPaths(node, pv, env) {
  const definition = { params: node.params, body: node.body, env: null };
  const nextEnv = env.withFunc(node.name, node.params.length, definition);
  definition.env = nextEnv;
  yield* evaluatePaths(node.rest, pv, nextEnv);
});

definePaths('Bind', function* bindPaths(node, pv, env) {
  for (const value of evaluate(node.source, pv.value, env)) {
    yield* bindPatterns(node.patterns, value, env, (bound) => evaluatePaths(node.body, pv, bound));
  }
});

// --- the shared exports -------------------------------------------------------------------------------------------

/** jq's getpath of one path array on one value: each step is indexValue, so a missing key is null and a step that
 * cannot index raises. */
export function getPath(value, path) {
  let current = value;
  for (const key of path) current = indexValue(current, key);
  return current;
}

/** The path arrays `path(node)` yields on `value` in `env`, with jq's "Invalid path expression with result ..."
 * error for a result that is no path. */
export function* pathsOf(node, value, env) {
  for (const pv of evaluatePaths(node, { path: [], value }, env)) {
    if (pv.path === null) throw new JqError(`Invalid path expression with result ${dumpTrunc(pv.value)}`);
    yield pv.path;
  }
}

// --- the builtins ---------------------------------------------------------------------------------------------------

/** A path argument of getpath, or jq's error for one that is no array. */
function checkPath(p) {
  if (!Array.isArray(p)) throw new JqError('Path must be specified as an array');
  return p;
}

defineBuiltin({
  name: 'getpath',
  arity: 1,
  gen: function* getpathGen(input, args, _env) {
    for (const p of evaluate(args[0].node, input, args[0].env)) yield getPath(input, checkPath(p));
  },
  paths: function* getpathPaths(pv, args, _env) {
    for (const p of evaluate(args[0].node, pv.value, args[0].env)) {
      const path = checkPath(p);
      yield { path: pv.path === null ? null : [...pv.path, ...path], value: getPath(pv.value, path) };
    }
  },
});

defineBuiltin({
  name: 'path',
  arity: 1,
  gen: function* pathGen(input, args, _env) {
    yield* pathsOf(args[0].node, input, args[0].env);
  },
});

/** The paths of every value of `value` below the root, in pre-order: each child, then its own children. */
function* walkPaths(value, prefix) {
  if (!Array.isArray(value) && !isObject(value)) return;
  for (const [key, child] of entriesOf(value)) {
    const path = [...prefix, key];
    yield path;
    yield* walkPaths(child, path);
  }
}

/** The paths of `value` whose value passes `filter`: the filter runs on every value, the root included (its error
 * still raises), but the root's path is never yielded, and a path is yielded once for each truthy output. */
function* walkPathsFilter(value, prefix, filter, env) {
  for (const out of evaluate(filter.node, value, filter.env)) {
    if (truthy(out) && prefix.length > 0) yield prefix;
  }
  if (!Array.isArray(value) && !isObject(value)) return;
  for (const [key, child] of entriesOf(value)) yield* walkPathsFilter(child, [...prefix, key], filter, env);
}

defineBuiltin({ name: 'paths', arity: 0, gen: function* pathsGen(input) { yield* walkPaths(input, []); } });
defineBuiltin({ name: 'paths', arity: 1, gen: function* pathsGen1(input, args, env) { yield* walkPathsFilter(input, [], args[0], env); } });
