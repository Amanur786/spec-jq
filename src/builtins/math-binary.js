// L66-math-binary: the builtins pow, atan2, fmin, fmax, fmod, hypot, copysign, fdim, drem, nextafter, nexttoward and
// remainder (two arguments) and fma (three). Its row is in DESIGN.md "Leaves". The seed's stub: everything it
// registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L66-math-binary';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

const NAMES = ['pow', 'atan2', 'fmin', 'fmax', 'fmod', 'hypot', 'copysign', 'fdim', 'drem', 'nextafter', 'nexttoward',
  'remainder'];
for (const name of NAMES) defineBuiltin({ name, arity: 2, gen: stub });
defineBuiltin({ name: 'fma', arity: 3, gen: stub });
