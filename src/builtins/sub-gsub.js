// L73-sub-gsub: the builtins sub and gsub with two and three arguments, named captures bound as the replacement's
// input, a replacement that yields a stream. Its row is in DESIGN.md "Leaves". The seed's stub: everything it
// registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L73-sub-gsub';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'sub', arity: 2, gen: stub });
defineBuiltin({ name: 'sub', arity: 3, gen: stub });
defineBuiltin({ name: 'gsub', arity: 2, gen: stub });
defineBuiltin({ name: 'gsub', arity: 3, gen: stub });
