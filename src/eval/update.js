// L29-update: update-assignment `a |= f` (the first output of f, an empty update deleting the path) and the builtin
// map_values(f). Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin, defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L29-update';
const raise = () => notImplemented(LEAF);
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineSyntax('infix', '|=', raise);
defineNode('Update', raise);
defineBuiltin({ name: 'map_values', arity: 1, gen: stub });
