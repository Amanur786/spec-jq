// L38-entries (claim group G02-entries): the builtins to_entries and from_entries, with every key spelling
// from_entries accepts. Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L38-entries';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'to_entries', arity: 0, gen: stub });
defineBuiltin({ name: 'from_entries', arity: 0, gen: stub });
