// L63-finites (claim group G07-ieee): the builtins isfinite, finites and normals. Its row is in DESIGN.md "Leaves".
// The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request
// replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L63-finites';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'isfinite', arity: 0, gen: stub });
defineBuiltin({ name: 'finites', arity: 0, gen: stub });
defineBuiltin({ name: 'normals', arity: 0, gen: stub });
