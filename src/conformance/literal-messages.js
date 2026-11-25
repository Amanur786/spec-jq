// L85-literal-messages: the messages of `+`, `-`, `*`, `/` and `%`, and the key in the "Cannot index" message of
// `.[e]`, quote a literal by its text, as jq-1.8.2's messages do (`"a" + 1.000` raises string ("a") and number
// (1.000) cannot be added). Its row is in DESIGN.md "Leaves", its contract in "Wave 4: conformance". The seed's stub
// is inert, as every wave-4 stub is: the leaf refines entries other leaves own and registers nothing new, so this
// file refines nothing, and the seed answers this leaf's hidden cases as waves 1 to 3 and L81 do, which is the answer
// each of them is built to refute. Its one export throws this leaf's not-implemented JqError and nothing calls it;
// the leaf's pull request replaces this file whole.

import { notImplemented } from '../core/errors.js';

const LEAF = 'L85-literal-messages';

// pending(): this leaf's not-implemented error.
export function pending() {
  return notImplemented(LEAF);
}
