// L81-literal-text: number literals keep their text, as jq-1.8.2 keeps them: each number literal of the program and
// each number of the input is a LiteralNumber (core/literal.js) that L81's carriers pass on as it is, and tojson,
// tostring, string interpolation, @text and @json write it by its decNumber text. Its row is in DESIGN.md "Leaves",
// its contract in "Wave 4: conformance". The seed's stub is inert, as every wave-4 stub is: the leaf refines entries
// other leaves own and registers nothing new, so this file refines nothing and does not turn literals on, and the
// seed answers this leaf's hidden cases as waves 1 to 3 do, which is the answer each of them is built to refute. Its
// exports throw this leaf's not-implemented JqError and nothing calls them; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';

const LEAF = 'L81-literal-text';

// parseDecimal(text): the decimal of a number literal's text (JSON's number grammar, or jq's lexer's: `1.`, `.5`,
// leading zeros): {sign, digits, exponent}, `digits` the coefficient with leading zeros dropped and trailing zeros
// kept ('0' for a zero), `sign` 1 or -1, so the value is sign * digits * 10^exponent.
export function parseDecimal() {
  return notImplemented(LEAF);
}

// decimalText(decimal): decNumber's to-scientific-string of `decimal`, the text jq-1.8.2 writes for a literal.
export function decimalText() {
  return notImplemented(LEAF);
}

// literalOf(decimal): the LiteralNumber of `decimal`: its double as jq-1.8.2 makes it (the decimal rounded to 17
// significant digits, half to even, then to the nearest double) and its text (decimalText).
export function literalOf() {
  return notImplemented(LEAF);
}
