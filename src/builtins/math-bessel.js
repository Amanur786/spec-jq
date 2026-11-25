// L69-math-bessel: the builtins j0, j1, y0, y1, jn(n; x) and yn(n; x). Its row is in DESIGN.md "Leaves". The seed's
// stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it
// whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L69-math-bessel';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

for (const name of ['j0', 'j1', 'y0', 'y1']) defineBuiltin({ name, arity: 0, gen: stub });
defineBuiltin({ name: 'jn', arity: 2, gen: stub });
defineBuiltin({ name: 'yn', arity: 2, gen: stub });
