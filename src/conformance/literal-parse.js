// L84-literal-parse: `tonumber` of a string and `fromjson` make literals of the numbers they read, as jq-1.8.2 does
// (`"1.000" | tonumber | tojson` is "1.000"), and `tonumber` of a literal gives it back as it is. Its row is in
// DESIGN.md "Leaves", its contract in "Wave 4: conformance". The seed's stub is inert, as every wave-4 stub is: the
// leaf refines entries other leaves own and registers nothing new, so this file refines nothing, and the seed answers
// this leaf's hidden cases as waves 1 to 3 and L81 do, which is the answer each of them is built to refute. Its one
// export throws this leaf's not-implemented JqError and nothing calls it; the leaf's pull request replaces this file
// whole.

import { notImplemented } from '../core/errors.js';

const LEAF = 'L84-literal-parse';

// pending(): this leaf's not-implemented error.
export function pending() {
  return notImplemented(LEAF);
}
