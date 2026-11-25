// L75-strftime: the builtins strftime(fmt), todate and todateiso8601. Its row is in DESIGN.md "Leaves". The seed's
// stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it
// whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L75-strftime';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'strftime', arity: 1, gen: stub });
defineBuiltin({ name: 'todate', arity: 0, gen: stub });
defineBuiltin({ name: 'todateiso8601', arity: 0, gen: stub });
