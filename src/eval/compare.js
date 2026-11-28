// L11-compare: `==`, `!=`, `<`, `<=`, `>`, `>=` and jq's total order (jq-1.8.2 src/jv_aux.c jvp_cmp, src/jv.c
// jvp_equal). Values of different kinds order null < false < true < numbers < strings < arrays < objects. Numbers
// compare as doubles, NaN below every number (and never equal to anything); strings by their UTF-8 bytes, which is
// code point order; arrays lexically; objects by their sorted key lists, then by their values in that key order.

import { JqError } from '../core/errors.js';
import { defineOperator } from '../core/registry.js';
import { isObject } from '../core/value.js';

// jq's MAX_CMP_DEPTH and MAX_EQUAL_DEPTH: nesting deeper than this raises.
const MAX_DEPTH = 10000;

// The depth of the deepest value nested in `root` (0 for a scalar), measured without recursion.
function nesting(root) {
  let max = 0;
  const stack = [[root, 0]];
  while (stack.length > 0) {
    const [value, depth] = stack.pop();
    max = Math.max(max, depth);
    if (Array.isArray(value)) value.forEach((v) => stack.push([v, depth + 1]));
    else if (isObject(value)) Object.keys(value).forEach((k) => stack.push([value[k], depth + 1]));
  }
  return max;
}

// Two values both nested past jq's limit would raise before JavaScript's stack runs out.
function guardDepth(a, b, message) {
  if (typeof a === 'object' && typeof b === 'object' && nesting(a) > MAX_DEPTH && nesting(b) > MAX_DEPTH) {
    throw new JqError(message);
  }
}

function kindRank(value) {
  if (value === null) return 1;
  if (value === false) return 2;
  if (value === true) return 3;
  if (typeof value === 'number') return 4;
  if (typeof value === 'string') return 5;
  return Array.isArray(value) ? 6 : 7;
}

/** Two strings in the order of their UTF-8 bytes, that is of their code points. */
export function compareStrings(a, b) {
  if (a === b) return 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    if (a.charCodeAt(i) !== b.charCodeAt(i)) return a.codePointAt(i) - b.codePointAt(i);
  }
  return a.length - b.length;
}

function compareNumbers(a, b) {
  if (Number.isNaN(a)) return -1;
  if (Number.isNaN(b)) return 1;
  if (a < b) return -1;
  return a === b ? 0 : 1;
}

function compareArrays(a, b, depth) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    const r = compareAt(a[i], b[i], depth + 1);
    if (r !== 0) return r;
  }
  return a.length - b.length;
}

function compareObjects(a, b, depth) {
  const keysA = Object.keys(a).sort(compareStrings);
  const keysB = Object.keys(b).sort(compareStrings);
  const r = compareArrays(keysA, keysB, depth);
  if (r !== 0) return r;
  for (const key of keysA) {
    const v = compareAt(a[key], b[key], depth + 1);
    if (v !== 0) return v;
  }
  return 0;
}

function compareAt(a, b, depth) {
  if (depth > MAX_DEPTH) throw new JqError('Comparison too deep');
  const ka = kindRank(a);
  const kb = kindRank(b);
  if (ka !== kb) return ka - kb;
  if (ka === 4) return compareNumbers(a, b);
  if (ka === 5) return compareStrings(a, b);
  if (ka === 6) return compareArrays(a, b, depth);
  if (ka === 7) return compareObjects(a, b, depth);
  return 0;
}

/** jq's order: negative when a < b, 0 when they are equal in the order, positive when a > b. */
export function compare(a, b) {
  guardDepth(a, b, 'Comparison too deep');
  return compareAt(a, b, 0);
}

function equalObjects(a, b, depth) {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  for (const key of keys) if (!Object.hasOwn(b, key) || !equalAt(a[key], b[key], depth + 1)) return false;
  return true;
}

function equalArrays(a, b, depth) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (!equalAt(a[i], b[i], depth + 1)) return false;
  return true;
}

function equalAt(a, b, depth) {
  if (depth > MAX_DEPTH) throw new JqError('Equality check too deep');
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && equalArrays(a, b, depth);
  return isObject(a) && isObject(b) && equalObjects(a, b, depth);
}

/** jq's `==`: the same kind and the same contents (NaN equals nothing). */
export function equals(a, b) {
  guardDepth(a, b, 'Equality check too deep');
  return equalAt(a, b, 0);
}

defineOperator('==', (a, b) => equals(a, b));
defineOperator('!=', (a, b) => !equals(a, b));
defineOperator('<', (a, b) => compare(a, b) < 0);
defineOperator('<=', (a, b) => compare(a, b) <= 0);
defineOperator('>', (a, b) => compare(a, b) > 0);
defineOperator('>=', (a, b) => compare(a, b) >= 0);
