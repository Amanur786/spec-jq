// L12-call: calls, `name` and `name(a; b)`, `true`, `false` and `null`, name and arity resolution at compile time,
// the builtin calling conventions (DESIGN.md "Builtins"), and the builtins `empty` and `not` (DESIGN.md "Leaves").
// Node Call. Exports paramScope and callDefinition.
//
// A call resolves at run time to the innermost def (or filter parameter) of its name and arity, else to the
// registered builtin. A definition is {params, body, env}; a filter argument is a closure {params: [], body: node,
// env: caller's env}. A `$x` parameter binds `$x` once for each output of its argument, the first `$` parameter
// outermost, and binds `x` as a filter too. A builtin is `fn` (once for each argCombos tuple), `gen` (once, its
// arguments as closures {node, env}) or `params` + `body` (jq source compiled once, with only builtins in scope).
//
// A def body the program never reaches is not name-checked (L16-def): a leaf that parses such a body binds the
// compile-time variable `*unresolved` to an array, and an unknown name is then pushed there instead of failing.

import { JqCompileError } from '../core/errors.js';
import { builtinOf, defineBuiltin, defineNode, defineSyntax } from '../core/registry.js';
import { argCombos, evaluate } from '../core/eval.js';
import { Env } from '../core/env.js';
import { truthy } from '../core/value.js';
import { tokenize } from '../lexer/lexer.js';
import { parseProgram } from '../parser/parser.js';

const CONSTANTS = { true: true, false: false, null: null };

/** The compile-time scope a def body is parsed in: each parameter a filter of arity 0, a `$x` one a variable too. */
export function paramScope(scope, params) {
  let env = scope;
  for (const param of params) {
    const name = param.startsWith('$') ? param.slice(1) : param;
    env = env.withFunc(name, 0, true);
    if (param.startsWith('$')) env = env.withVar(name, true);
  }
  return env;
}

function parseArgs(p) {
  const args = [];
  if (!p.accept('(')) return args;
  do {
    args.push(p.parseQuery());
  } while (p.accept(';'));
  p.expect(')');
  return args;
}

function resolves(scope, name, arity) {
  return scope.getFunc(name, arity) !== undefined || builtinOf(name, arity) !== undefined;
}

defineSyntax('prefix', 'ident', (p, token) => {
  const name = token.value;
  if (Object.hasOwn(CONSTANTS, name) && !p.at('(')) return { kind: 'Literal', value: CONSTANTS[name] };
  const args = parseArgs(p);
  if (!resolves(p.scope, name, args.length)) {
    const message = `${name}/${args.length} is not defined`;
    const sink = p.scope.getVar('*unresolved');
    if (!Array.isArray(sink)) p.fail(message);
    sink.push(message);
  }
  return { kind: 'Call', name, args };
});

// Binds the parameters of a definition from `i` on, then runs `body(env)`: a filter parameter binds a closure, a `$`
// parameter its closure and, for each output of its argument (in the caller's env, on the call's input), the value.
function* bindParams(params, args, i, callerEnv, input, env, body) {
  if (i === params.length) {
    yield* body(env);
    return;
  }
  const param = params[i];
  const isValue = param.startsWith('$');
  const name = isValue ? param.slice(1) : param;
  const withClosure = env.withFunc(name, 0, { params: [], body: args[i], env: callerEnv });
  if (!isValue) {
    yield* bindParams(params, args, i + 1, callerEnv, input, withClosure, body);
    return;
  }
  for (const value of evaluate(args[i], input, callerEnv)) {
    yield* bindParams(params, args, i + 1, callerEnv, input, withClosure.withVar(name, value), body);
  }
}

/**
 * The outputs of calling `definition` ({params, body, env}) with the argument nodes `args` from `callerEnv`; `run`
 * evaluates the body (value mode by default; path mode passes its own).
 */
export function callDefinition(definition, args, input, callerEnv, run = (env) => evaluate(definition.body, input, env)) {
  return bindParams(definition.params, args, 0, callerEnv, input, definition.env, run);
}

const compiled = new WeakMap();

/** The definition of a jq-source builtin ({params, body: source}), compiled once with only builtins in scope. */
export function sourceDefinition(builtin) {
  let definition = compiled.get(builtin);
  if (definition === undefined) {
    const params = builtin.params ?? [];
    const body = parseProgram(tokenize(builtin.body), paramScope(Env.empty(), params));
    definition = { params, body, env: Env.empty() };
    compiled.set(builtin, definition);
  }
  return definition;
}

function* callFn(builtin, node, input, env) {
  for (const args of argCombos(node.args, input, env)) yield builtin.fn(input, ...args);
}

function callBuiltin(builtin, node, input, env) {
  if (builtin.fn !== undefined) return callFn(builtin, node, input, env);
  if (builtin.gen !== undefined) return builtin.gen(input, node.args.map((arg) => ({ node: arg, env })), env);
  return callDefinition(sourceDefinition(builtin), node.args, input, env);
}

defineNode('Call', (node, input, env) => {
  const definition = env.getFunc(node.name, node.args.length);
  if (definition !== undefined) return callDefinition(definition, node.args, input, env);
  const builtin = builtinOf(node.name, node.args.length);
  if (builtin === undefined) throw new JqCompileError(`${node.name}/${node.args.length} is not defined`);
  return callBuiltin(builtin, node, input, env);
});

defineBuiltin({ name: 'empty', arity: 0, gen: () => [] });
defineBuiltin({ name: 'not', arity: 0, fn: (input) => !truthy(input) });
