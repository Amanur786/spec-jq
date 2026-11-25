// L76-strptime: the builtins strptime(fmt), fromdate and fromdateiso8601. Its row is in DESIGN.md "Leaves". The
// seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces
// it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L76-strptime';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'strptime', arity: 1, gen: stub });
defineBuiltin({ name: 'fromdate', arity: 0, gen: stub });
defineBuiltin({ name: 'fromdateiso8601', arity: 0, gen: stub });
