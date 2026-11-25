// L74-time-parts: the builtins gmtime and mktime, broken-down time in UTC. Its row is in DESIGN.md "Leaves". The
// seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces
// it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L74-time-parts';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'gmtime', arity: 0, gen: stub });
defineBuiltin({ name: 'mktime', arity: 0, gen: stub });
