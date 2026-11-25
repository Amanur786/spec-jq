// L53-ascii-case (claim group G06-codepoints): the builtins ascii_downcase and ascii_upcase. Its row is in DESIGN.md
// "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull
// request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L53-ascii-case';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'ascii_downcase', arity: 0, gen: stub });
defineBuiltin({ name: 'ascii_upcase', arity: 0, gen: stub });
