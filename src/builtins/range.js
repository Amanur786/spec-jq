// L34-range: the builtins range(n), range(a; b) and range(a; b; step). Its row is in DESIGN.md "Leaves". The seed's
// stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it
// whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L34-range';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'range', arity: 1, gen: stub });
defineBuiltin({ name: 'range', arity: 2, gen: stub });
defineBuiltin({ name: 'range', arity: 3, gen: stub });
