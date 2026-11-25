// L32-recurse: recursive descent, `..`, recurse, recurse(f) and recurse(f; cond), in path mode too. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's
// pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin, defineSyntax } from '../core/registry.js';

const LEAF = 'L32-recurse';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineSyntax('prefix', '..', () => notImplemented(LEAF));
defineBuiltin({ name: 'recurse', arity: 0, gen: stub, paths: stub });
defineBuiltin({ name: 'recurse', arity: 1, gen: stub, paths: stub });
defineBuiltin({ name: 'recurse', arity: 2, gen: stub, paths: stub });
