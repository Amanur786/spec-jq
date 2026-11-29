// L51-trim: the builtins trim, ltrim and rtrim, over jq's whitespace set. Its row is in DESIGN.md "Leaves".
// jq-1.8.2 trims Unicode White_Space (U+0009-U+000D, U+0020, U+0085, U+00A0, U+1680, U+2000-U+200A,
// U+2028, U+2029, U+202F, U+205F, U+3000): exactly what \p{White_Space} matches, and not U+FEFF.
// A non-string input raises "trim input must be a string", for all three.

import { JqError } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEADING_WS = /^\p{White_Space}+/u;
const TRAILING_WS = /\p{White_Space}+$/u;

function trimBoth(input) {
  if (typeof input !== 'string') throw new JqError('trim input must be a string');
  return input.replace(LEADING_WS, '').replace(TRAILING_WS, '');
}

function trimLeft(input) {
  if (typeof input !== 'string') throw new JqError('trim input must be a string');
  return input.replace(LEADING_WS, '');
}

function trimRight(input) {
  if (typeof input !== 'string') throw new JqError('trim input must be a string');
  return input.replace(TRAILING_WS, '');
}

defineBuiltin({ name: 'trim', arity: 0, fn: trimBoth });
defineBuiltin({ name: 'ltrim', arity: 0, fn: trimLeft });
defineBuiltin({ name: 'rtrim', arity: 0, fn: trimRight });
