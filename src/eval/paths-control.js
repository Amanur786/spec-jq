// L27-paths-control: path mode for If, Alternative, Try, Reduce, Foreach, and Label (DESIGN.md "Path mode").

import { Break, JqError } from '../core/errors.js';
import { evaluate, evaluatePaths } from '../core/eval.js';
import { bindPatterns } from '../core/patterns.js';
import { definePaths } from '../core/registry.js';
import { identical, truthy } from '../core/value.js';

const IDENTITY = Object.freeze({ kind: 'Identity' });
const OPEN = [null];

function asPath(value, refPv) {
  return { path: identical(value, refPv.value) ? refPv.path : null, value };
}

function* ifPaths(node, pv, env) {
  for (const cond of evaluate(node.cond, pv.value, env)) {
    if (truthy(cond)) yield* evaluatePaths(node.then, pv, env);
    else if (node.else !== null) yield* evaluatePaths(node.else, pv, env);
    else yield pv;
  }
}

function* alternativePaths(node, pv, env) {
  let produced = false;
  for (const out of evaluatePaths(node.left, pv, env)) {
    if (truthy(out.value)) {
      produced = true;
      yield out;
    }
  }
  if (!produced) yield* evaluatePaths(node.right, pv, env);
}

function* tryPaths(node, pv, env) {
  try {
    yield* evaluatePaths(node.body, pv, env);
  } catch (err) {
    if (!(err instanceof JqError)) throw err;
    if (node.handler !== null) {
      yield* evaluatePaths(node.handler, asPath(err.value, pv), env);
    }
  }
}

function* evalIndexInLoop(node, curPv, env, ref) {
  for (const key of evaluate(node.key, curPv.value, env)) {
    const step = { kind: 'Index', target: IDENTITY, key: { kind: 'Literal', value: key }, optional: node.optional };
    for (const target of evalInLoop(node.target, curPv, env, ref)) {
      yield* evaluatePaths(step, target, env);
    }
  }
}

function* evalSliceInLoop(node, curPv, env, ref) {
  const froms = node.from === null ? OPEN : evaluate(node.from, curPv.value, env);
  for (const from of froms) {
    const tos = node.to === null ? OPEN : evaluate(node.to, curPv.value, env);
    for (const to of tos) {
      const step = {
        kind: 'Slice',
        target: IDENTITY,
        from: from === null ? null : { kind: 'Literal', value: from },
        to: to === null ? null : { kind: 'Literal', value: to },
        optional: node.optional,
      };
      for (const target of evalInLoop(node.target, curPv, env, ref)) {
        yield* evaluatePaths(step, target, env);
      }
    }
  }
}

function* evalIfInLoop(node, curPv, env, ref) {
  for (const cond of evaluate(node.cond, curPv.value, env)) {
    if (truthy(cond)) yield* evalInLoop(node.then, curPv, env, ref);
    else if (node.else !== null) yield* evalInLoop(node.else, curPv, env, ref);
    else yield curPv;
  }
}

// Evaluate a loop body expression carrying jq's single path state `ref` so a non-path step leaves
// `ref` intact and a value identical to `ref.value` (such as `$x`) takes `ref.path` back.
function* evalInLoop(node, curPv, env, ref) {
  if (node.kind === 'Identity') {
    yield curPv;
    return;
  }
  if (node.kind === 'Var') {
    yield asPath(env.getVar(node.name), ref);
    return;
  }
  if (node.kind === 'Pipe') {
    for (const mid of evalInLoop(node.left, curPv, env, ref)) {
      yield* evalInLoop(node.right, mid, env, mid.path !== null ? mid : ref);
    }
    return;
  }
  if (node.kind === 'Comma') {
    yield* evalInLoop(node.left, curPv, env, ref);
    yield* evalInLoop(node.right, curPv, env, ref);
    return;
  }
  if (node.kind === 'Index') {
    yield* evalIndexInLoop(node, curPv, env, ref);
    return;
  }
  if (node.kind === 'Slice') {
    yield* evalSliceInLoop(node, curPv, env, ref);
    return;
  }
  if (node.kind === 'Iterate') {
    const step = { kind: 'Iterate', target: IDENTITY, optional: node.optional };
    for (const target of evalInLoop(node.target, curPv, env, ref)) yield* evaluatePaths(step, target, env);
    return;
  }
  if (node.kind === 'If') {
    yield* evalIfInLoop(node, curPv, env, ref);
    return;
  }
  for (const out of evaluatePaths(node, curPv, env)) {
    yield out.path !== null ? out : asPath(out.value, ref);
  }
}

function* reducePaths(node, pv, env) {
  let first = true;
  for (const initPv of evaluatePaths(node.init, pv, env)) {
    const afterInit = initPv.path !== null ? initPv : pv;
    const srcVal = first ? pv.value : null;
    first = false;
    let acc = initPv;
    for (const itemPv of evaluatePaths(node.source, asPath(srcVal, afterInit), env)) {
      const afterSrc = itemPv.path !== null ? itemPv : afterInit;
      for (const nextPv of bindPatterns(node.patterns, itemPv.value, env, (bound) => {
        const prev = acc;
        acc = { path: null, value: null };
        return evalInLoop(node.update, asPath(prev.value, afterSrc), bound, afterSrc);
      })) {
        acc = asPath(nextPv.value, afterInit);
      }
    }
    yield acc;
  }
}

function* stepForeachPaths(node, box, afterSrc, boundEnv) {
  const prev = box.state;
  box.state = null;
  for (const nextPv of evalInLoop(node.update, asPath(prev, afterSrc), boundEnv, afterSrc)) {
    box.state = nextPv.value;
    if (node.extract === null) {
      yield nextPv;
    } else {
      const extractRef = nextPv.path !== null ? nextPv : afterSrc;
      yield* evalInLoop(node.extract, nextPv, boundEnv, extractRef);
    }
  }
}

function* foreachPaths(node, pv, env) {
  for (const initPv of evaluatePaths(node.init, pv, env)) {
    const afterInit = initPv.path !== null ? initPv : pv;
    const box = { state: initPv.value };
    for (const itemPv of evaluatePaths(node.source, asPath(pv.value, afterInit), env)) {
      const afterSrc = itemPv.path !== null ? itemPv : afterInit;
      yield* bindPatterns(node.patterns, itemPv.value, env, (bound) => stepForeachPaths(node, box, afterSrc, bound));
    }
  }
}

function* labelPaths(node, pv, env) {
  const id = Symbol(node.name);
  try {
    yield* evaluatePaths(node.body, pv, env.withLabel(node.name, id));
  } catch (err) {
    if (err instanceof Break && err.label === id) return;
    throw err;
  }
}

definePaths('If', ifPaths);
definePaths('Alternative', alternativePaths);
definePaths('Try', tryPaths);
definePaths('Reduce', reducePaths);
definePaths('Foreach', foreachPaths);
definePaths('Label', labelPaths);
