// L48-convert: the builtins tostring, tojson, tonumber and toboolean. Its row is in DESIGN.md "Leaves". The seed's
// stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it
// whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L48-convert';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'tostring', arity: 0, gen: stub });
defineBuiltin({ name: 'tojson', arity: 0, gen: stub });
defineBuiltin({ name: 'tonumber', arity: 0, gen: stub });
defineBuiltin({ name: 'toboolean', arity: 0, gen: stub });
