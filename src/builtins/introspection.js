// L79-introspection: the builtins builtins (jq-1.8.2's own list), have_decnum and have_literal_numbers. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's
// pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L79-introspection';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'builtins', arity: 0, gen: stub });
defineBuiltin({ name: 'have_decnum', arity: 0, gen: stub });
defineBuiltin({ name: 'have_literal_numbers', arity: 0, gen: stub });
