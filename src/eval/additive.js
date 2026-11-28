// L09-additive: `+`, `-` and unary minus over every pair of types (DESIGN.md "Leaves").

import { evaluate } from '../core/eval.js';
import { typeError, typeError2 } from '../core/messages.js';
import { defineNode, defineOperator, defineSyntax } from '../core/registry.js';
import { hasKey, isObject, newObject } from '../core/value.js';

function deepEquals(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEquals(v, b[i]));
  }
  if (isObject(a) && isObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    return keysA.length === keysB.length && keysA.every((k) => hasKey(b, k) && deepEquals(a[k], b[k]));
  }
  return false;
}

/** add(a, b): jq's `a + b`. */
export function add(a, b) {
  if (a === null) return b;
  if (b === null) return a;
  if (typeof a === 'number' && typeof b === 'number') return a + b;
  if (typeof a === 'string' && typeof b === 'string') return a + b;
  if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
  if (isObject(a) && isObject(b)) {
    const out = newObject();
    for (const k of Object.keys(a)) out[k] = a[k];
    for (const k of Object.keys(b)) out[k] = b[k];
    return out;
  }
  throw typeError2(a, b, 'cannot be added');
}

/** subtract(a, b): jq's `a - b`. */
export function subtract(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.filter((item) => !b.some((rem) => deepEquals(item, rem)));
  }
  throw typeError2(a, b, 'cannot be subtracted');
}

/** negate(a): jq's `-a`. */
export function negate(a) {
  if (typeof a !== 'number') throw typeError(a, 'cannot be negated');
  return a === 0 ? 0 : -a;
}

function* evaluateNegate(node, input, env) {
  for (const val of evaluate(node.operand, input, env)) yield negate(val);
}

defineSyntax('prefix', '-', (p) => ({ kind: 'Negate', operand: p.parsePostfix() }));
defineNode('Negate', evaluateNegate);
defineOperator('+', add);
defineOperator('-', subtract);
