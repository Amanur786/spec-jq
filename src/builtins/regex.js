// L70-regex: regular expressions, the builtins test and match over the Oniguruma subset jq's manual documents (flags
// g, i, x, n, s, l, p; offsets and lengths in code points). Its row is in DESIGN.md "Leaves". The seed's stub:
// everything it registers and exports throws this leaf's not-implemented JqError; the leaf's pull request replaces
// it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L70-regex';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'test', arity: 1, gen: stub });
defineBuiltin({ name: 'test', arity: 2, gen: stub });
defineBuiltin({ name: 'match', arity: 1, gen: stub });
defineBuiltin({ name: 'match', arity: 2, gen: stub });

// matches(input, regex, flags, testOnly): jq's `_match_impl`, the match objects ({offset, length, string, captures})
// of `regex` on the string `input` under `flags` (a string or null), or one boolean when `testOnly`.
export function matches() {
  return notImplemented(LEAF);
}
