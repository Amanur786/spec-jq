// L55-flatten-reverse: the builtins flatten, flatten(depth) and reverse. Its row is in DESIGN.md "Leaves". The seed's
// stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it
// whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L55-flatten-reverse';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'flatten', arity: 0, gen: stub });
defineBuiltin({ name: 'flatten', arity: 1, gen: stub });
defineBuiltin({ name: 'reverse', arity: 0, gen: stub });
