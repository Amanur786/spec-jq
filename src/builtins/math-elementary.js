// L65-math-elementary: the builtins exp, exp2, exp10, expm1, log, log2, log10, log1p and the trigonometric and
// hyperbolic functions. Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this
// leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L65-math-elementary';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

const NAMES = ['exp', 'exp2', 'exp10', 'expm1', 'log', 'log2', 'log10', 'log1p', 'sin', 'cos', 'tan', 'asin', 'acos',
  'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh'];
for (const name of NAMES) defineBuiltin({ name, arity: 0, gen: stub });
