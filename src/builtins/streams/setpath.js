// L77-streams helpers: jq-1.8.2's jv_setpath and jv_set (src/jv_aux.c), with parse_slice and jv_array_set's checks,
// for the state fromstream builds and the event truncate_stream rewrites. Each step reads the key with jv_get first
// (indexValue, whose errors come first), then clears and sets it, so jq's errors come in jq's order:
//
//   string key   on an object or null: that key set (null becomes an object)
//   number key   on an array or null: NaN refused, truncated toward zero, a negative one counted from the end, the
//                array padded with nulls; "Out of bounds negative array index", "Array index too large"
//   object key   on an array or null: a slice {"start", "end"} replaced by an array; on a string "Cannot update string
//                slices"
//   any other    `Cannot update field at <key type> index of <target type>`

import { JqError } from '../../core/errors.js';
import { isObject, newObject, typeOf } from '../../core/value.js';
import { indexValue } from '../../eval/access.js';

const INT_MAX = 2147483647;
const INT_MIN = -2147483648;
const SLICE_TEXT = 'Array/string slice indices must be integers';

// parse_slice: the [start, end] a slice key {"start", "end"} covers in an array of `size` items.
function sliceRange(size, key) {
  let from = Object.hasOwn(key, 'start') ? key.start : undefined;
  let to = Object.hasOwn(key, 'end') ? key.end : undefined;
  if (from === null) from = 0;
  if (to === null) to = size;
  if (typeof from !== 'number' || typeof to !== 'number') throw new JqError(SLICE_TEXT);
  if (Number.isNaN(from)) from = 0;
  if (from < 0) from = Math.max(from + size, 0);
  const start = Math.trunc(Math.min(from, size));
  if (Number.isNaN(to)) to = size;
  if (to < 0) to += size;
  if (to < 0) to = start;
  let end = Math.min(to > INT_MAX ? INT_MAX : Math.trunc(to), size);
  if (end < size && end < to) end += 1;
  return [start, Math.max(start, end)];
}

function withElement(array, key, value) {
  if (Number.isNaN(key)) throw new JqError('Cannot set array element at NaN index');
  let at = Math.trunc(Math.min(Math.max(key, INT_MIN), INT_MAX));
  if (at < 0) at += array.length;
  if (at < 0) throw new JqError('Out of bounds negative array index');
  if (at > INT_MAX >> 2) throw new JqError('Array index too large');
  const out = array.slice();
  while (out.length < at) out.push(null);
  out[at] = value;
  return out;
}

// The bounds are read first (their own errors win), then the value must be an array.
function withSlice(array, key, value) {
  const bounds = sliceRange(array.length, key);
  if (Array.isArray(value)) return array.slice(0, bounds[0]).concat(value, array.slice(bounds[1]));
  throw new JqError('A slice of an array can only be assigned another array');
}

const withField = (object, key, value) => Object.assign(Object.assign(newObject(), object), { [key]: value });

// jv_set: `target` with `key` set to `value`.
function setKey(target, key, value) {
  const open = target === null;
  if (typeof key === 'string' && (open || isObject(target))) return withField(target, key, value);
  if (typeof key === 'number' && (open || Array.isArray(target))) return withElement(target ?? [], key, value);
  if (isObject(key) && (open || Array.isArray(target))) return withSlice(target ?? [], key, value);
  if (isObject(key) && typeof target === 'string') throw new JqError('Cannot update string slices');
  throw new JqError(`Cannot update field at ${typeOf(key)} index of ${typeOf(target)}`);
}

/** jv_setpath: `root` with the value at `path` (an array of keys) replaced by `value`. */
export function setPathIn(root, path, value) {
  if (path.length === 0) return value;
  const [key, ...rest] = path;
  if (isObject(key)) return setKey(root, key, setPathIn(indexValue(root, key), rest, value));
  const inner = indexValue(root, key);
  return setKey(setKey(root, key, null), key, setPathIn(inner, rest, value));
}
