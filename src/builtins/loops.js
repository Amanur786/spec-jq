// L37-loops: the builtins while(cond; update), until(cond; next) and repeat(f). Its row is in DESIGN.md "Leaves". The
// seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces
// it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L37-loops';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'while', arity: 2, gen: stub });
defineBuiltin({ name: 'until', arity: 2, gen: stub });
defineBuiltin({ name: 'repeat', arity: 1, gen: stub });
