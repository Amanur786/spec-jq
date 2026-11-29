// L10-multiplicative: `*`, `/` and `%`, with string repetition, string division, object deep merge and jq's integer
// modulo (DESIGN.md "Leaves").

import { utf8Length } from '../core/dump.js';
import { JqError } from '../core/errors.js';
import { typeError2 } from '../core/messages.js';
import { defineOperator } from '../core/registry.js';
import { hasKey, isObject, newObject } from '../core/value.js';

const INT32_MAX = 2147483647;
const MAX_REPEAT_BYTES = INT32_MAX - 16;
const MAX_MERGE_DEPTH = 10000;
const INT64_MIN_NUM = -9223372036854775808;
const INT64_MIN = -(1n << 63n);
const INT64_MAX = (1n << 63n) - 1n;

function repeatString(str, num) {
  if (num < 0 || Number.isNaN(num)) return null;
  const count = num > INT32_MAX ? INT32_MAX : Math.trunc(num);
  const bytes = utf8Length(str);
  if (bytes * count >= MAX_REPEAT_BYTES) throw new JqError('Repeat string result too long');
  if (bytes === 0 || count === 0) return '';
  return str.repeat(count);
}

function mergeRecursive(a, b, depth) {
  if (depth > MAX_MERGE_DEPTH) throw new JqError('Object merge too deep');
  const out = newObject();
  for (const key of Object.keys(a)) out[key] = a[key];
  for (const key of Object.keys(b)) {
    const rhs = b[key];
    out[key] = hasKey(out, key) && isObject(out[key]) && isObject(rhs)
      ? mergeRecursive(out[key], rhs, depth + 1)
      : rhs;
  }
  return out;
}

function dtoi(n) {
  if (n < INT64_MIN_NUM) return INT64_MIN;
  if (-n <= INT64_MIN_NUM) return INT64_MAX;
  return BigInt(Math.trunc(n));
}

/** multiply(a, b): jq's `a * b`. */
export function multiply(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a * b;
  if (typeof a === 'string' && typeof b === 'number') return repeatString(a, b);
  if (typeof a === 'number' && typeof b === 'string') return repeatString(b, a);
  if (isObject(a) && isObject(b)) return mergeRecursive(a, b, 0);
  throw typeError2(a, b, 'cannot be multiplied');
}

/** divide(a, b): jq's `a / b`. */
export function divide(a, b) {
  if (typeof a === 'number' && typeof b === 'number') {
    if (b === 0) throw typeError2(a, b, 'cannot be divided because the divisor is zero');
    return a / b;
  }
  if (typeof a === 'string' && typeof b === 'string') {
    if (a === '') return [];
    if (b === '') return Array.from(a);
    return a.split(b);
  }
  throw typeError2(a, b, 'cannot be divided');
}

/** modulo(a, b): jq's `a % b`. */
export function modulo(a, b) {
  if (typeof a !== 'number' || typeof b !== 'number') {
    throw typeError2(a, b, 'cannot be divided (remainder)');
  }
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.NaN;
  const bi = dtoi(b);
  if (bi === 0n) throw typeError2(a, b, 'cannot be divided (remainder) because the divisor is zero');
  return bi === -1n ? 0 : Number(dtoi(a) % bi);
}

defineOperator('*', multiply);
defineOperator('/', divide);
defineOperator('%', modulo);
