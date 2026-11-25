// L71-capture-scan: the builtins capture, capture(re; flags), scan and scan(re; flags). Its row is in DESIGN.md
// "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull
// request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L71-capture-scan';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'capture', arity: 1, gen: stub });
defineBuiltin({ name: 'capture', arity: 2, gen: stub });
defineBuiltin({ name: 'scan', arity: 1, gen: stub });
defineBuiltin({ name: 'scan', arity: 2, gen: stub });
