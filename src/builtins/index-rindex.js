// L47-index-rindex (claim group G05-indices): the builtins index(i) and rindex(i). Its row is in DESIGN.md "Leaves".
// The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request
// replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L47-index-rindex';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'index', arity: 1, gen: stub });
defineBuiltin({ name: 'rindex', arity: 1, gen: stub });
