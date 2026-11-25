// L10-multiplicative: `*`, `/` and `%`, with string repetition, string division, object deep merge and jq's integer
// modulo. Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers and exports throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineOperator } from '../core/registry.js';

const LEAF = 'L10-multiplicative';
const stub = () => notImplemented(LEAF);

defineOperator('*', stub);
defineOperator('/', stub);
defineOperator('%', stub);

// multiply(a, b): jq's a * b.
export function multiply() {
  return notImplemented(LEAF);
}

// divide(a, b): jq's a / b.
export function divide() {
  return notImplemented(LEAF);
}

// modulo(a, b): jq's a % b.
export function modulo() {
  return notImplemented(LEAF);
}
