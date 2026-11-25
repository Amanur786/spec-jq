// L09-additive: addition and subtraction, `+`, `-` and unary minus over every pair of types. Its row is in DESIGN.md
// "Leaves". The seed's stub: everything it registers and exports throws this leaf's not-implemented JqError; the
// leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineOperator, defineSyntax } from '../core/registry.js';

const LEAF = 'L09-additive';
const stub = () => notImplemented(LEAF);

defineSyntax('prefix', '-', stub);
defineNode('Negate', stub);
defineOperator('+', stub);
defineOperator('-', stub);

// add(a, b): jq's a + b.
export function add() {
  return notImplemented(LEAF);
}

// subtract(a, b): jq's a - b.
export function subtract() {
  return notImplemented(LEAF);
}

// negate(a): jq's -a.
export function negate() {
  return notImplemented(LEAF);
}
