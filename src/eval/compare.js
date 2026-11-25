// L11-compare: `==`, `!=`, `<`, `<=`, `>`, `>=` and jq's total order of values. Its row is in DESIGN.md "Leaves". The
// seed's stub: everything it registers and exports throws this leaf's not-implemented JqError; the leaf's pull
// request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineOperator } from '../core/registry.js';

const LEAF = 'L11-compare';
const stub = () => notImplemented(LEAF);

defineOperator('==', stub);
defineOperator('!=', stub);
defineOperator('<', stub);
defineOperator('<=', stub);
defineOperator('>', stub);
defineOperator('>=', stub);

// compare(a, b): -1, 0 or 1 by jq's order: null < false < true < numbers < strings (by code point) < arrays
// (element by element) < objects (by sorted key sets, then values key by key).
export function compare() {
  return notImplemented(LEAF);
}

// equals(a, b): jq's a == b.
export function equals() {
  return notImplemented(LEAF);
}
