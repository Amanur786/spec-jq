// compile(filter) (leaf L01-api, DESIGN.md "The pipeline"): the AST of the program text, by tokenize (src/lexer) and
// parseProgram (src/parser) under an empty compile-time scope (core/env.js); a program jq refuses is a thrown
// JqCompileError. The seed's stub: compile throws L01-api's not-implemented JqError, and L01-api's pull request
// replaces this file whole.

import './lexer/lexer.js';
import './parser/parser.js';
import './core/env.js';
import { notImplemented } from './core/errors.js';

const LEAF = 'L01-api';

// compile(filter): the AST of the jq program `filter`.
export function compile() {
  return notImplemented(LEAF);
}
