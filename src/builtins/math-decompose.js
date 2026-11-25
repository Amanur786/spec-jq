// L67-math-decompose: the builtins frexp, modf, ldexp, scalb, scalbln, logb and significand. Its row is in DESIGN.md
// "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull
// request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L67-math-decompose';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'frexp', arity: 0, gen: stub });
defineBuiltin({ name: 'modf', arity: 0, gen: stub });
defineBuiltin({ name: 'ldexp', arity: 2, gen: stub });
defineBuiltin({ name: 'scalb', arity: 2, gen: stub });
defineBuiltin({ name: 'scalbln', arity: 2, gen: stub });
defineBuiltin({ name: 'logb', arity: 0, gen: stub });
defineBuiltin({ name: 'significand', arity: 0, gen: stub });
