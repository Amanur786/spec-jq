// L02-lexer: every token of the language, string escapes and interpolation, comments. Its row is in DESIGN.md
// "Leaves"; the token shapes are core/syntax.js's. The seed's stub: what it exports throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';

const LEAF = 'L02-lexer';

// tokenize(text): the program text's tokens, ending with one `eof` token; a text jq cannot lex is a JqCompileError.
export function tokenize() {
  return notImplemented(LEAF);
}
