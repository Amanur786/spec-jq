// L60-transpose-combinations: the builtins transpose, combinations and combinations(n). Its row is in DESIGN.md
// "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull
// request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L60-transpose-combinations';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'transpose', arity: 0, gen: stub });
defineBuiltin({ name: 'combinations', arity: 0, gen: stub });
defineBuiltin({ name: 'combinations', arity: 1, gen: stub });
