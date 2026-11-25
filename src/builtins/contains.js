// L44-contains (claim group G04-contains): the builtin contains(b), substring on strings and recursive on arrays and
// objects. Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L44-contains';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'contains', arity: 1, gen: stub });
