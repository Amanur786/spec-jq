// L06-access: access, `.foo`, `."foo"`, `.[e]` and slices `.[a:b]` on arrays, strings and null. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers and exports throws this leaf's not-implemented
// JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L06-access';
const stub = () => notImplemented(LEAF);

defineSyntax('prefix', 'field', stub);
defineSyntax('postfix', 'field', stub);
defineSyntax('postfix', '[', stub);
defineSyntax('postfix', 'dotstring', stub);
defineNode('Index', stub);
defineNode('Slice', stub);

// indexValue(value, key): jq's `.[key]` on one value (an array key on an array gives the indices of that sub-array).
export function indexValue() {
  return notImplemented(LEAF);
}

// sliceValue(value, from, to): jq's `.[from:to]` on one value, `null` for an open end.
export function sliceValue() {
  return notImplemented(LEAF);
}
