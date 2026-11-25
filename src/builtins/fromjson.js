// L49-fromjson: the builtin fromjson, jq's JSON text parser (nan and NaN accepted, jq's own error messages). Its row
// is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the
// leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L49-fromjson';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'fromjson', arity: 0, gen: stub });
