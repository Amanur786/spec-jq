// L28-setpath-del: the builtins setpath(p; v), delpaths(ps), del(f) and pick(f). Its row is in DESIGN.md "Leaves".
// The seed's stub: everything it registers and exports throws this leaf's not-implemented JqError; the leaf's pull
// request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L28-setpath-del';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'setpath', arity: 2, gen: stub });
defineBuiltin({ name: 'delpaths', arity: 1, gen: stub });
defineBuiltin({ name: 'del', arity: 1, gen: stub });
defineBuiltin({ name: 'pick', arity: 1, gen: stub });

// setPath(value, path, x): jq's setpath of one path array on one value.
export function setPath() {
  return notImplemented(LEAF);
}

// deletePaths(value, paths): jq's delpaths, every path deleted from the longest down.
export function deletePaths() {
  return notImplemented(LEAF);
}
