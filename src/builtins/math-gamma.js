// L68-math-gamma: the builtins gamma, lgamma, tgamma, lgamma_r, erf and erfc. Its row is in DESIGN.md "Leaves". The
// seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces
// it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L68-math-gamma';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

const NAMES = ['gamma', 'lgamma', 'tgamma', 'lgamma_r', 'erf', 'erfc'];
for (const name of NAMES) defineBuiltin({ name, arity: 0, gen: stub });
