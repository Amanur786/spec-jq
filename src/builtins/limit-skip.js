// L35-limit-skip: the builtins limit(n; f) and skip(n; f), in path mode too. Its row is in DESIGN.md "Leaves". The
// seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces
// it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L35-limit-skip';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'limit', arity: 2, gen: stub, paths: stub });
defineBuiltin({ name: 'skip', arity: 2, gen: stub, paths: stub });
