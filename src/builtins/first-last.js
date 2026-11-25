// L36-first-last: the builtins first, first(f), last, last(f), nth(n), nth(n; f) and isempty(f), in path mode too.
// Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented
// JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L36-first-last';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'first', arity: 0, gen: stub, paths: stub });
defineBuiltin({ name: 'first', arity: 1, gen: stub, paths: stub });
defineBuiltin({ name: 'last', arity: 0, gen: stub, paths: stub });
defineBuiltin({ name: 'last', arity: 1, gen: stub, paths: stub });
defineBuiltin({ name: 'nth', arity: 1, gen: stub, paths: stub });
defineBuiltin({ name: 'nth', arity: 2, gen: stub, paths: stub });
defineBuiltin({ name: 'isempty', arity: 1, gen: stub });
