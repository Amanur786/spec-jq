// The ONE canonical encoder of spec-jq's case records. tools/run.mjs encodes what the working tree's jq answers with
// it, and the expected side is encoded with it too, from what the pinned jq-1.8.2 answers (each `jq -c` output line
// JSON.parsed first), so the two sides of a case compare as text and as a digest:
//
//   JSON text with no spaces; object keys sorted by UTF-16 code units at every level; arrays in order; strings as
//   JSON.stringify writes them (a lone surrogate as its \uXXXX escape); numbers as JSON.stringify writes the double
//   (-0 as 0), except +Infinity -> 1.7976931348623157e+308, -Infinity -> -1.7976931348623157e+308 and NaN -> null,
//   which is how jq prints them
//
// A record's digest is the sha256 (hex) of the UTF-8 bytes of its canonical text (recordDigest).
//
// Only JSON values encode: null, booleans, numbers, strings, dense arrays and plain objects (an Object.prototype or
// null prototype, own enumerable string keys), nested to any depth (the walk keeps its own stack, never recursion).
// Anything else, undefined, a function, a symbol, a bigint, a Map, a class instance, an array hole, a cycle, throws a
// TypeError: what a tree yields is data, and a value that is not JSON has no canonical text. No dependencies but node's
// own crypto.

import { createHash } from 'node:crypto';

/** How +Infinity is written: the largest double, as jq prints infinite. */
export const INFINITY_TEXT = '1.7976931348623157e+308';
/** How -Infinity is written. */
export const NEG_INFINITY_TEXT = '-1.7976931348623157e+308';

function plainObject(value) {
  const proto = Object.getPrototypeOf(value);
  return proto === null || Object.getPrototypeOf(proto) === null;
}

function kindOf(value) {
  if (value === undefined) return 'undefined';
  if (typeof value === 'object') return `an object of ${Object.prototype.toString.call(value)}`;
  return `a ${typeof value}`;
}

function scalarText(value) {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'string':
      return JSON.stringify(value);
    case 'number':
      if (Number.isNaN(value)) return 'null';
      if (value === Infinity) return INFINITY_TEXT;
      if (value === -Infinity) return NEG_INFINITY_TEXT;
      return JSON.stringify(value);
    default:
      return null;
  }
}

/** The canonical JSON text of a JSON value; a TypeError for anything that is not one. */
export function canonical(value) {
  const parts = [];
  // Frames, popped last first: {v} a value to write, {text} text to emit as it is, {leave} a container whose members
  // are all out (it leaves the open set, which only ever holds the containers being written: a cycle meets one).
  const stack = [{ v: value }];
  const open = new Set();
  while (stack.length > 0) {
    const frame = stack.pop();
    if (frame.text !== undefined) {
      parts.push(frame.text);
      continue;
    }
    if (frame.leave !== undefined) {
      open.delete(frame.leave);
      continue;
    }
    const v = frame.v;
    const scalar = scalarText(v);
    if (scalar !== null) {
      parts.push(scalar);
      continue;
    }
    if (typeof v !== 'object') throw new TypeError(`canon: not a JSON value: ${kindOf(v)}`);
    if (open.has(v)) throw new TypeError('canon: not a JSON value: a cycle');
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i += 1) {
        if (!Object.hasOwn(v, i)) throw new TypeError(`canon: not a JSON value: an array with a hole at ${i}`);
      }
      open.add(v);
      parts.push('[');
      stack.push({ leave: v }, { text: ']' });
      for (let i = v.length - 1; i >= 0; i -= 1) {
        stack.push({ v: v[i] });
        if (i > 0) stack.push({ text: ',' });
      }
      continue;
    }
    if (!plainObject(v)) throw new TypeError(`canon: not a JSON value: ${kindOf(v)}`);
    const keys = Object.keys(v).sort();
    open.add(v);
    parts.push('{');
    stack.push({ leave: v }, { text: '}' });
    for (let i = keys.length - 1; i >= 0; i -= 1) {
      stack.push({ v: v[keys[i]] }, { text: `${JSON.stringify(keys[i])}:` });
      if (i > 0) stack.push({ text: ',' });
    }
  }
  return parts.join('');
}

/** sha256 (hex) of the UTF-8 bytes of a record's canonical text. */
export function recordDigest(record) {
  return createHash('sha256').update(canonical(record), 'utf8').digest('hex');
}
