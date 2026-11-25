// L64-math-rounding: the builtins floor, ceil, round, trunc, rint, nearbyint, fabs, sqrt, cbrt and abs. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's
// pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L64-math-rounding';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

for (const name of ['floor', 'ceil', 'round', 'trunc', 'rint', 'nearbyint', 'fabs', 'sqrt', 'cbrt', 'abs']) {
  defineBuiltin({ name, arity: 0, gen: stub });
}
