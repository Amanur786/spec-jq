// L62-ieee (claim group G07-ieee): the builtins infinite, nan, isinfinite, isnan and isnormal. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's
// pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L62-ieee';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'infinite', arity: 0, gen: stub });
defineBuiltin({ name: 'nan', arity: 0, gen: stub });
defineBuiltin({ name: 'isinfinite', arity: 0, gen: stub });
defineBuiltin({ name: 'isnan', arity: 0, gen: stub });
defineBuiltin({ name: 'isnormal', arity: 0, gen: stub });
