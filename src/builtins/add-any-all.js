// L33-add-any-all: the builtins add, add(f), any, any(c), any(g; c), all, all(c) and all(g; c). Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's
// pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L33-add-any-all';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'add', arity: 0, gen: stub });
defineBuiltin({ name: 'add', arity: 1, gen: stub });
defineBuiltin({ name: 'any', arity: 0, gen: stub });
defineBuiltin({ name: 'any', arity: 1, gen: stub });
defineBuiltin({ name: 'any', arity: 2, gen: stub });
defineBuiltin({ name: 'all', arity: 0, gen: stub });
defineBuiltin({ name: 'all', arity: 1, gen: stub });
defineBuiltin({ name: 'all', arity: 2, gen: stub });
