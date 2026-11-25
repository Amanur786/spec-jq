// L51-trim: the builtins trim, ltrim and rtrim, over jq's whitespace set. Its row is in DESIGN.md "Leaves". The
// seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces
// it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L51-trim';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'trim', arity: 0, gen: stub });
defineBuiltin({ name: 'ltrim', arity: 0, gen: stub });
defineBuiltin({ name: 'rtrim', arity: 0, gen: stub });
