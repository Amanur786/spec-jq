// L52-explode-implode (claim group G06-codepoints): the builtins explode and implode, code points, surrogate pairs
// and invalid input. Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L52-explode-implode';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'explode', arity: 0, gen: stub });
defineBuiltin({ name: 'implode', arity: 0, gen: stub });
