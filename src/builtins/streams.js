// L77-streams: the builtins tostream, fromstream(f) and truncate_stream(f). Its row is in DESIGN.md "Leaves". The
// seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces
// it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L77-streams';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'tostream', arity: 0, gen: stub });
defineBuiltin({ name: 'fromstream', arity: 1, gen: stub });
defineBuiltin({ name: 'truncate_stream', arity: 1, gen: stub });
