// L72-split-regex: the builtins split(re; flags), splits(re) and splits(re; flags). Its row is in DESIGN.md "Leaves".
// The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request
// replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L72-split-regex';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'split', arity: 2, gen: stub });
defineBuiltin({ name: 'splits', arity: 1, gen: stub });
defineBuiltin({ name: 'splits', arity: 2, gen: stub });
