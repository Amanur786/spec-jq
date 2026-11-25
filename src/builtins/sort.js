// L40-sort (claim group G03-sorting): the builtins sort and sort_by(f), stable, by every output of f. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's
// pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L40-sort';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'sort', arity: 0, gen: stub });
defineBuiltin({ name: 'sort_by', arity: 1, gen: stub });
