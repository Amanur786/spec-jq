// L50-affixes: the builtins startswith, endswith, ltrimstr, rtrimstr and trimstr. Its row is in DESIGN.md "Leaves".
// The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request
// replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L50-affixes';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'startswith', arity: 1, gen: stub });
defineBuiltin({ name: 'endswith', arity: 1, gen: stub });
defineBuiltin({ name: 'ltrimstr', arity: 1, gen: stub });
defineBuiltin({ name: 'rtrimstr', arity: 1, gen: stub });
defineBuiltin({ name: 'trimstr', arity: 1, gen: stub });
