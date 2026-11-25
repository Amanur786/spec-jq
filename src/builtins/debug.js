// L80-debug: the builtins debug, debug(msgs) and stderr. jq() writes nothing anywhere, so each passes its input on
// unchanged; debug(msgs) still runs msgs, and an error it raises is the program's. Its row is in DESIGN.md "Leaves".
// The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request
// replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L80-debug';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'debug', arity: 0, gen: stub });
defineBuiltin({ name: 'debug', arity: 1, gen: stub });
defineBuiltin({ name: 'stderr', arity: 0, gen: stub });
