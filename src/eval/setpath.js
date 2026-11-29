// L28-setpath-del: the builtins setpath(p; v), delpaths(ps), del(f) and pick(f) (DESIGN.md "Leaves"), after
// jq-1.8.2's jv_set, jv_dels, jv_setpath and jv_delpaths (src/jv_aux.c), jv_array_set (src/jv.c) and src/builtin.jq
// (`def del(f): delpaths([path(f)]);` and pick), ported from jq (MIT licence), messages to the letter. Exports
// setPath and deletePaths. No value is changed in place: each step builds the new array or object.
//
// setpath walks down the path with jq's jv_get, then sets from the deepest key up. On the way down jq first sets
// each key that is not a slice to null, so that step's error (a NaN or an out-of-bounds negative index, an array
// key) comes before any error from deeper in the path. null takes any key, becoming an object or an array.
//
// delpaths sorts the paths, so a path comes before the longer ones under it, and deletes level by level: the keys
// deleted whole at a level go together (jv_dels), after the deletions under the other keys of that level. An empty
// path deletes everything (null); a path through null deletes nothing.

import { JqError } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';
import { isObject, newObject, typeOf } from '../core/value.js';
import { indexValue } from './access.js';
import { compare, equals } from './compare.js';
import { getPath, pathsOf } from './paths.js';

const MAX_PATH_DEPTH = 10000;
const INT_MAX = 2147483647;
const INT_MIN = -2147483648;
// jv_array_set's bound: `Array index too large` past (INT_MAX >> 2).
const MAX_ARRAY_INDEX = 536870911;

// jv_array_set by the number `key`: truncated, a negative one counted from the end, the gap filled with nulls.
function setElement(array, key, value) {
  if (Number.isNaN(key)) throw new JqError('Cannot set array element at NaN index');
  let index = Math.trunc(Math.min(Math.max(key, INT_MIN), INT_MAX));
  if (index < 0) index += array.length;
  if (index < 0) throw new JqError('Out of bounds negative array index');
  if (index > MAX_ARRAY_INDEX) throw new JqError('Array index too large');
  const out = array.slice();
  while (out.length < index) out.push(null);
  out[index] = value;
  return out;
}

// The slice `key` of `array` with only its start bound kept, so it runs to the array's end.
function fromStart(key) {
  const out = newObject();
  out.start = key.start;
  out.end = null;
  return out;
}

// jv_set by the slice `key` ({start, end}): the elements it selects are replaced by those of `value`. The bounds
// are read off what the slice selects (L06's parse_slice, which also raises for bounds that are not numbers).
function setSlice(array, key, value) {
  const selected = indexValue(array, key);
  if (!Array.isArray(value)) throw new JqError('A slice of an array can only be assigned another array');
  const start = array.length - indexValue(array, fromStart(key)).length;
  return [...array.slice(0, start), ...value, ...array.slice(start + selected.length)];
}

function setField(object, key, value) {
  const out = Object.assign(newObject(), object);
  out[key] = value;
  return out;
}

// jq's jv_set: `target` with `key` set to `value`.
function setKey(target, key, value) {
  const kind = typeOf(target);
  const keyKind = typeOf(key);
  const empty = target === null;
  if (keyKind === 'string' && (kind === 'object' || empty)) return setField(target, key, value);
  if (keyKind === 'number' && (kind === 'array' || empty)) return setElement(empty ? [] : target, key, value);
  if (keyKind === 'object' && (kind === 'array' || empty)) return setSlice(empty ? [] : target, key, value);
  if (keyKind === 'object' && kind === 'string') throw new JqError('Cannot update string slices');
  throw new JqError(`Cannot update field at ${keyKind} index of ${kind}`);
}

function checkPath(path) {
  if (!Array.isArray(path)) throw new JqError('Path must be specified as an array');
  if (path.length > MAX_PATH_DEPTH) throw new JqError('Path too deep');
}

/** jq's setpath: `value` with what sits at `path` (an array of keys) replaced by `x`, or a thrown JqError. */
export function setPath(value, path, x) {
  checkPath(path);
  const steps = [];
  let current = value;
  for (const key of path) {
    const under = indexValue(current, key);
    if (!isObject(key)) setKey(current, key, null);
    steps.push(current);
    current = under;
  }
  let out = x;
  for (let i = path.length - 1; i >= 0; i--) out = setKey(steps[i], path[i], out);
  return out;
}

// What jv_dels deletes from an array of `length`: the indices its number keys name and the ranges of its slices.
function doomedOf(array, keys) {
  const indices = new Set();
  const ranges = [];
  for (const key of keys) {
    if (typeof key === 'number') {
      if (!Number.isNaN(key)) indices.add(Math.trunc(key) + (key < 0 ? array.length : 0));
    } else if (isObject(key)) {
      const start = array.length - indexValue(array, fromStart(key)).length;
      ranges.push([start, start + indexValue(array, key).length]);
    } else {
      throw new JqError(`Cannot delete ${typeOf(key)} element of array`);
    }
  }
  return (i) => indices.has(i) || ranges.some(([start, end]) => start <= i && i < end);
}

function deleteFields(object, keys) {
  const out = Object.assign(newObject(), object);
  for (const key of keys) {
    if (typeof key !== 'string') throw new JqError(`Cannot delete ${typeOf(key)} field of object`);
    delete out[key];
  }
  return out;
}

// jq's jv_dels: `target` without the members `keys` name.
function deleteKeys(target, keys) {
  if (target === null || keys.length === 0) return target;
  if (Array.isArray(target)) {
    const doomed = doomedOf(target, keys);
    return target.filter((_member, i) => !doomed(i));
  }
  if (isObject(target)) return deleteFields(target, keys);
  throw new JqError(`Cannot delete fields from ${typeOf(target)}`);
}

// jq's delpaths_sorted: `paths` are sorted, all longer than `depth`, and agree on their first `depth` keys.
function deleteSorted(target, paths, depth) {
  const whole = [];
  let out = target;
  let i = 0;
  while (i < paths.length) {
    const key = paths[i][depth];
    let j = i + 1;
    while (j < paths.length && equals(key, paths[j][depth])) j += 1;
    if (paths[i].length === depth + 1) {
      whole.push(key);
    } else {
      const under = indexValue(out, key);
      if (under !== null) out = setKey(out, key, deleteSorted(under, paths.slice(i, j), depth + 1));
    }
    i = j;
  }
  return deleteKeys(out, whole);
}

/** jq's delpaths: `value` without what sits at each of `paths` (an array of path arrays), or a thrown JqError. */
export function deletePaths(value, paths) {
  if (!Array.isArray(paths)) throw new JqError('Paths must be specified as an array');
  const sorted = paths.slice().sort(compare);
  for (const path of sorted) {
    if (!Array.isArray(path)) throw new JqError(`Path must be specified as array, not ${typeOf(path)}`);
    if (path.length > MAX_PATH_DEPTH) throw new JqError('Path too deep');
  }
  if (sorted.length === 0) return value;
  if (sorted[0].length === 0) return null;
  return deleteSorted(value, sorted, 0);
}

// del(f): `delpaths([path(f)])`, every path of `f` gathered before anything is deleted.
function* del(input, [f]) {
  yield deletePaths(input, [...pathsOf(f.node, input, f.env)]);
}

// pick(f): `. as $in | reduce path(f) as $a (null; setpath($a; $in | getpath($a)))`.
function* pick(input, [f]) {
  let out = null;
  for (const path of pathsOf(f.node, input, f.env)) out = setPath(out, path, getPath(input, path));
  yield out;
}

defineBuiltin({ name: 'setpath', arity: 2, fn: setPath });
defineBuiltin({ name: 'delpaths', arity: 1, fn: deletePaths });
defineBuiltin({ name: 'del', arity: 1, gen: del });
defineBuiltin({ name: 'pick', arity: 1, gen: pick });
