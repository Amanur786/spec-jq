// L03-parser: the parser core, the Pratt loop over core/syntax.js's binding powers, statements, postfix suffixes,
// Binary nodes and the compile-time scope; every construct's own parse function comes from the registry. Its row is
// in DESIGN.md "Leaves", the parser object `p` it hands each parse function in DESIGN.md "The parser". The seed's
// stub: what it exports throws this leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';

const LEAF = 'L03-parser';

// parseProgram(tokens, scope): the AST of a whole program (an empty program is `.`); `scope`, an Env, names what is
// already defined (a jq-coded builtin's parameters). A program jq refuses is a JqCompileError.
export function parseProgram() {
  return notImplemented(LEAF);
}
