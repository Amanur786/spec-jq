// L77-streams: the builtins tostream, fromstream(f) and truncate_stream(f), as jq-1.8.2 defines them in
// src/builtin.jq, written out here so they need no builtin outside this leaf's ancestors:
//
//   def tostream: path(def r: (.[]?|r), .; r) as $p | getpath($p) | reduce path(.[]?) as $q ([$p, .]; [$p+$q]);
//       every path in post-order (children first); a scalar or an empty array or object gives [path, value], any
//       other value the closing event [path + its last key]
//   def fromstream(i): {x: null, e: false} as $init | foreach i as $i ($init;
//       if .e then $init else . end
//       | if $i|length == 2
//         then setpath(["e"]; $i[0]|length==0) | setpath(["x"]+$i[0]; $i[1])
//         else setpath(["e"]; $i[0]|length==1) end;
//       if .e then .x else empty end);
//   def truncate_stream(stream): . as $n | null | stream | . as $input
//       | if (.[0]|length) > $n then setpath([0];$input[0][$n:]) else empty end;
//       (the stream runs on null, and $n, the input, is compared in jq's order)
//
// Each error is jq's, raised where jq raises it: `length`'s, jv_get's (indexValue), `+`'s (add) and jv_setpath's.

import { dumpTrunc } from '../core/dump.js';
import { JqError } from '../core/errors.js';
import { evaluate, evaluatePaths } from '../core/eval.js';
import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { isObject, objectOf } from '../core/value.js';
import { indexValue, sliceValue } from '../eval/access.js';
import { add } from '../eval/additive.js';
import { compare } from '../eval/compare.js';
import { setPathIn } from './streams/setpath.js';

// jq's `length`: null 0, a number its absolute value, a string its code points, an array or object its size.
function lengthOf(value) {
  if (value === null) return 0;
  switch (typeof value) {
    case 'boolean':
      throw typeError(value, 'has no length');
    case 'number':
      return Math.abs(value);
    case 'string':
      return Array.from(value).length;
    default:
      return Array.isArray(value) ? value.length : Object.keys(value).length;
  }
}

// The keys `.[]?` walks: an array's indices, an object's keys in order; none for anything else.
function keysOf(value) {
  if (Array.isArray(value)) return value.map((_x, i) => i);
  return isObject(value) ? Object.keys(value) : [];
}

// The events of `value`, whose path is `path`, in tostream's order.
function* eventsOf(value, path) {
  const keys = keysOf(value);
  if (keys.length === 0) {
    yield [path, value];
    return;
  }
  for (const key of keys) yield* eventsOf(value[key], [...path, key]);
  yield [[...path, keys[keys.length - 1]]];
}

// One UPDATE of fromstream's foreach on the state {x, e}, already reset after an emitting event.
function nextState(state, event) {
  if (lengthOf(event) !== 2) return { x: state.x, e: lengthOf(indexValue(event, 0)) === 1 };
  const path = indexValue(event, 0);
  const e = lengthOf(path) === 0;
  const full = add(['x'], path);
  return { x: setPathIn(state.x, full.slice(1), indexValue(event, 1)), e };
}

// Each state of fromstream's foreach that emits its .x, over the stream's events.
function* emitting(events) {
  let state = { x: null, e: false };
  for (const event of events) {
    state = nextState(state.e ? { x: null, e: false } : state, event);
    if (state.e) yield state;
  }
}

function* fromStream(input, [events]) {
  for (const state of emitting(evaluate(events.node, input, events.env))) yield state.x;
}

// The values of path-mode outputs.
function* valuesOf(pairs) {
  for (const pv of pairs) yield pv.value;
}

// In path mode jq runs foreach's source in path mode too, and the state is no path of the input, so EXTRACT's `.x`
// raises at the first emitting state.
function invalidAccess(state) {
  const shown = dumpTrunc(objectOf([['x', state.x], ['e', true]]));
  throw new JqError(`Invalid path expression near attempt to access element "x" of ${shown}`);
}

function* fromStreamPaths(pv, [events]) {
  for (const state of emitting(valuesOf(evaluatePaths(events.node, pv, events.env)))) yield invalidAccess(state);
}

// One event of truncate_stream at depth `depth`: the event with its path cut, or undefined when it is dropped.
function truncated(depth, event) {
  const path = indexValue(event, 0);
  if (!(compare(lengthOf(path), depth) > 0)) return undefined;
  return setPathIn(event, [0], sliceValue(path, depth, null));
}

function* truncateStream(input, [events]) {
  for (const event of evaluate(events.node, null, events.env)) {
    const out = truncated(input, event);
    if (out !== undefined) yield out;
  }
}

// In path mode jq runs `null | stream` in path mode (so the stream's own path errors are raised), and each event it
// rewrites is no path of the input.
function* truncateStreamPaths(pv, [events]) {
  const source = { kind: 'Pipe', left: { kind: 'Literal', value: null }, right: events.node };
  for (const event of evaluatePaths(source, pv, events.env)) {
    const value = truncated(pv.value, event.value);
    if (value !== undefined) yield { path: null, value };
  }
}

defineBuiltin({ name: 'tostream', arity: 0, gen: (input) => eventsOf(input, []) });
defineBuiltin({ name: 'fromstream', arity: 1, gen: fromStream, paths: fromStreamPaths });
defineBuiltin({ name: 'truncate_stream', arity: 1, gen: truncateStream, paths: truncateStreamPaths });
