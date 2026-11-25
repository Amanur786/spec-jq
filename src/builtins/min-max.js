// L43-min-max (claim group G03-sorting): the builtins min, max, min_by(f) and max_by(f). Its row is in DESIGN.md
// "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull
// request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L43-min-max';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'min', arity: 0, gen: stub });
defineBuiltin({ name: 'max', arity: 0, gen: stub });
defineBuiltin({ name: 'min_by', arity: 1, gen: stub });
defineBuiltin({ name: 'max_by', arity: 1, gen: stub });
