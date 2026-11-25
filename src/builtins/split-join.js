// L54-split-join: the builtins split(s) on a plain string separator and join(s). Its row is in DESIGN.md "Leaves".
// The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request
// replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L54-split-join';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'split', arity: 1, gen: stub });
defineBuiltin({ name: 'join', arity: 1, gen: stub });
