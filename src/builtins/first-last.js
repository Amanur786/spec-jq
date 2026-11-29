// L36-first-last: first, last, nth($n), first(f), last(f), nth($n; g) and isempty(g), in value and path mode
// (DESIGN.md "Leaves", "Builtins"), jq-1.8.2's
//
//   def first: .[0];   def last: .[-1];   def nth($n): .[$n];
//   def first(g): label $out | g | ., break $out;
//   def isempty(g): first((g|false), true);
//   def nth($n; g): if $n < 0 then error("nth doesn't support negative indices") else first(skip($n; g)) end;
//
// and last(f), which outputs f's last output and keeps a path only when that output is the input (gen_last_1).
// first, last and nth/1 are index steps in path mode; isempty's false keeps the path of g's first output when the value
// there is false, and its true the input's path when the input is true.

import { dumpTrunc } from '../core/dump.js';
import { evaluate, evaluatePaths } from '../core/eval.js';
import { JqError } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';
import { identical } from '../core/value.js';
import { indexValue } from '../eval/access.js';
import { subtract } from '../eval/additive.js';
import { compare } from '../eval/compare.js';

const keep = (pv, value) => ({ path: identical(value, pv.value) ? pv.path : null, value });

// An index step in path mode: the pair at `key` below `pv`.
function stepPath(pv, key) {
  if (pv.path === null) {
    throw new JqError(`Invalid path expression near attempt to access element ${dumpTrunc(key)} of ${dumpTrunc(pv.value)}`);
  }
  return { path: [...pv.path, key], value: indexValue(pv.value, key) };
}

const indexed = (key) => ({ fn: (input) => indexValue(input, key), paths: function* at(pv) { yield stepPath(pv, key); } });

function* firstOf(items) {
  for (const item of items) {
    yield item;
    return;
  }
}

function* lastOf(items, wrap) {
  let found = false;
  let last;
  for (const item of items) {
    found = true;
    last = item;
  }
  if (found) yield wrap(last);
}

// first(skip($n; items)), after nth's own check of $n.
function* nthOf(items, n) {
  if (compare(n, 0) < 0) throw new JqError("nth doesn't support negative indices");
  let left = n;
  for (const item of items) {
    if (compare(n, 0) > 0) left = subtract(left, 1);
    if (compare(n, 0) === 0 || compare(left, 0) < 0) {
      yield item;
      return;
    }
  }
}

const run = (g, input) => evaluate(g.node, input, g.env);
const runPaths = (g, pv) => evaluatePaths(g.node, pv, g.env);

defineBuiltin({ name: 'first', arity: 0, ...indexed(0) });
defineBuiltin({ name: 'last', arity: 0, ...indexed(-1) });
defineBuiltin({
  name: 'nth',
  arity: 1,
  gen: function* nth(input, [n]) {
    for (const key of run(n, input)) yield indexValue(input, key);
  },
  paths: function* nthPath(pv, [n]) {
    for (const key of run(n, pv.value)) yield stepPath(pv, key);
  },
});
defineBuiltin({ name: 'first', arity: 1, gen: (input, [g]) => firstOf(run(g, input)), paths: (pv, [g]) => firstOf(runPaths(g, pv)) });
defineBuiltin({
  name: 'last',
  arity: 1,
  gen: (input, [g]) => lastOf(run(g, input), (value) => value),
  paths: (pv, [g]) => lastOf(runPaths(g, pv), (pair) => keep(pv, pair.value)),
});
defineBuiltin({
  name: 'nth',
  arity: 2,
  gen: function* nthOutput(input, [n, g]) {
    for (const count of run(n, input)) yield* nthOf(run(g, input), count);
  },
  paths: function* nthPair(pv, [n, g]) {
    for (const count of run(n, pv.value)) yield* nthOf(runPaths(g, pv), count);
  },
});
defineBuiltin({
  name: 'isempty',
  arity: 1,
  gen: function* isempty(input, [g]) {
    yield firstOf(run(g, input)).next().done === true;
  },
  paths: function* isemptyPath(pv, [g]) {
    for (const pair of firstOf(runPaths(g, pv))) {
      yield { path: pair.value === false ? pair.path : null, value: false };
      return;
    }
    yield keep(pv, true);
  },
});
