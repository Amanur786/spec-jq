// L82-literal-negation: unary `-`, `length` and `abs` of a literal keep it a literal, as jq-1.8.2's decimal negation
// and absolute value do: `-0` is 0 (so `-0 | tostring` is "0", while an input -0 stays "-0") and `-1.50` writes
// -1.50. Its row is in DESIGN.md "Leaves", its contract in "Wave 4: conformance". The seed's stub is inert, as every
// wave-4 stub is: the leaf refines entries other leaves own and registers nothing new, so this file refines nothing,
// and the seed answers this leaf's hidden cases as waves 1 to 3 and L81 do, which is the answer each of them is built
// to refute. Its one export throws this leaf's not-implemented JqError and nothing calls it; the leaf's pull request
// replaces this file whole.

import { notImplemented } from '../core/errors.js';

const LEAF = 'L82-literal-negation';

// pending(): this leaf's not-implemented error.
export function pending() {
  return notImplemented(LEAF);
}
