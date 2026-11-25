// L46-indices (claim group G05-indices): the builtin indices(i), code point offsets on strings, positions on arrays.
// Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented
// JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L46-indices';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'indices', arity: 1, gen: stub });
