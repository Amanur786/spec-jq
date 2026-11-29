// L32-recurse: recursive descent `..`, recurse, recurse(f) and recurse(f; cond), iterative in value and path modes.

import { evaluate, evaluatePaths } from '../core/eval.js';
import { defineBuiltin, defineSyntax } from '../core/registry.js';
import { isObject, truthy } from '../core/value.js';
import { entriesOf } from '../eval/iterate.js';

function* recurseIter(start, childrenOf) {
  const stack = [{ value: start, iter: null }];
  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    if (top.iter === null) {
      yield top.value;
      top.iter = childrenOf(top.value)[Symbol.iterator]();
    }
    const step = top.iter.next();
    if (step.done) {
      stack.pop();
    } else {
      stack.push({ value: step.value, iter: null });
    }
  }
}

function* defaultChildren(value) {
  if (!Array.isArray(value) && !isObject(value)) return;
  for (const [, child] of entriesOf(value)) yield child;
}

function* defaultPathChildren(pv) {
  if (!Array.isArray(pv.value) && !isObject(pv.value)) return;
  for (const [k, child] of entriesOf(pv.value)) {
    yield { path: pv.path === null ? null : [...pv.path, k], value: child };
  }
}

function* condChildren(value, f, cond) {
  for (const next of evaluate(f.node, value, f.env)) {
    for (const ok of evaluate(cond.node, next, cond.env)) {
      if (truthy(ok)) yield next;
    }
  }
}

function* condPathChildren(pv, f, cond) {
  for (const nextPv of evaluatePaths(f.node, pv, f.env)) {
    for (const ok of evaluate(cond.node, nextPv.value, cond.env)) {
      if (truthy(ok)) yield nextPv;
    }
  }
}

defineSyntax('prefix', '..', () => ({ kind: 'Call', name: 'recurse', args: [] }));

defineBuiltin({
  name: 'recurse',
  arity: 0,
  gen: (input) => recurseIter(input, defaultChildren),
  paths: (pv) => recurseIter(pv, defaultPathChildren),
});

defineBuiltin({
  name: 'recurse',
  arity: 1,
  gen: (input, [f]) => recurseIter(input, (v) => evaluate(f.node, v, f.env)),
  paths: (pv, [f]) => recurseIter(pv, (cur) => evaluatePaths(f.node, cur, f.env)),
});

defineBuiltin({
  name: 'recurse',
  arity: 2,
  gen: (input, [f, cond]) => recurseIter(input, (v) => condChildren(v, f, cond)),
  paths: (pv, [f, cond]) => recurseIter(pv, (cur) => condPathChildren(cur, f, cond)),
});
