// L02-lexer: every token of the language (DESIGN.md "Tokens"; the shapes are core/syntax.js's), after jq-1.8.2's
// src/lexer.l. tokenize(text) gives the program's tokens, ending with one `eof` token. A string token's value is its
// parts: text, and for each `\(...)` interpolation the token array of what it holds, ending with its own `eof`.

import { JqCompileError } from '../core/errors.js';
import { KEYWORDS, PUNCTUATION } from '../core/syntax.js';
import { wellFormed } from '../core/value.js';

const NAME = '[a-zA-Z_][a-zA-Z_0-9]*';
const QUALIFIED = `(?:${NAME}::)*${NAME}`;

// Whitespace, and comments: `#` to the end of the line, where a backslash takes the backslash or the line end after it.
const BLANK = /(?:[ \t\r\n]+|#(?:\\(?:\\|\r?\n)|(?!\r?\n)[^\n])*)+/y;
const NUMBER = /(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/y;
const FIELD = new RegExp(`\\.${NAME}`, 'y');
const IDENT = new RegExp(QUALIFIED, 'y');
const BINDING = new RegExp(`\\$${QUALIFIED}`, 'y');
const FORMAT = /@[a-zA-Z0-9_]+/y;
const PLAIN = /[^\\"]+/y;
const ESCAPES = /(?:\\[^u(]|\\u[a-zA-Z0-9]{0,4})+/y;
const HEX4 = /^[0-9a-fA-F]{4}$/;

const SIMPLE_ESCAPES = new Map([
  ['"', '"'], ['\\', '\\'], ['/', '/'], ['b', '\b'], ['f', '\f'], ['n', '\n'], ['r', '\r'], ['t', '\t'],
]);
const CLOSER_OF = new Map([['(', ')'], ['[', ']'], ['{', '}']]);
const CLOSERS = new Set(CLOSER_OF.values());

// The token kinds one pattern reads, tried in this order; each makes its token's fields from the matched text.
const PATTERNS = [
  [NUMBER, (text) => ({ type: 'number', value: Number(text), text })],
  [FIELD, (text) => ({ type: 'field', value: text.slice(1) })],
  [IDENT, (text) => ({ type: KEYWORDS.has(text) ? 'keyword' : 'ident', value: text })],
  [BINDING, (text) => (KEYWORDS.has(text) ? { type: 'keyword', value: text } : { type: 'binding', value: text.slice(1) })],
  [FORMAT, (text) => ({ type: 'format', value: text.slice(1) })],
];

function isHighSurrogate(code) {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code) {
  return code >= 0xdc00 && code <= 0xdfff;
}

class Lexer {
  constructor(text) {
    this.text = text;
    this.pos = 0;
    this.line = 1;
  }

  fail(message) {
    throw new JqCompileError(`${message} at line ${this.line}`);
  }

  // The text `pattern` matches at the current position, consumed; null when it does not match there.
  take(pattern) {
    pattern.lastIndex = this.pos;
    const found = pattern.exec(this.text);
    if (found === null) return null;
    this.advance(found[0].length);
    return found[0];
  }

  advance(length) {
    const end = this.pos + length;
    for (let i = this.text.indexOf('\n', this.pos); i !== -1 && i < end; i = this.text.indexOf('\n', i + 1)) {
      this.line += 1;
    }
    this.pos = end;
  }

  atEnd() {
    return this.pos >= this.text.length;
  }

  // The tokens up to the end of the text, or, inside a string, up to the `)` that closes its interpolation.
  run(interpolation) {
    const tokens = [];
    const open = [];
    for (;;) {
      this.take(BLANK);
      const mark = { start: this.pos, line: this.line };
      const closing = interpolation && open.length === 0 && this.text[this.pos] === ')';
      if (closing || this.atEnd()) {
        if (interpolation && !closing) this.fail('unfinished string interpolation');
        if (closing) this.advance(1);
        tokens.push({ type: 'eof', value: null, ...mark });
        return tokens;
      }
      tokens.push({ ...this.readToken(open), ...mark });
    }
  }

  readToken(open) {
    if (this.text[this.pos] === '"') return { type: 'string', value: this.readString() };
    for (const [pattern, make] of PATTERNS) {
      const text = this.take(pattern);
      if (text !== null) return make(text);
    }
    return this.readPunctuation(open);
  }

  // One punctuation token, the longest that matches; brackets must pair up, as jq's lexer has them.
  readPunctuation(open) {
    const text = PUNCTUATION.find((p) => this.text.startsWith(p, this.pos));
    if (text === undefined) this.fail(`invalid character ${JSON.stringify(this.text[this.pos])}`);
    if (CLOSER_OF.has(text)) open.push(CLOSER_OF.get(text));
    else if (CLOSERS.has(text) && open.pop() !== text) this.fail(`unmatched ${text}`);
    this.advance(text.length);
    return { type: 'punct', value: text };
  }

  // The parts of the string that starts at the current `"`.
  readString() {
    this.advance(1);
    const parts = [];
    let text = '';
    for (;;) {
      if (this.atEnd()) this.fail('unfinished string');
      if (this.text[this.pos] === '"') break;
      if (this.text.startsWith('\\(', this.pos)) {
        this.advance(2);
        if (text !== '') parts.push(text);
        text = '';
        parts.push(this.run(true));
      } else {
        text += this.take(PLAIN) ?? this.readEscapes();
      }
    }
    this.advance(1);
    if (text !== '' || parts.length === 0) parts.push(text);
    return parts.map((part) => (typeof part === 'string' ? wellFormed(part) : part));
  }

  // A run of escapes, read as jq's JSON parser reads it between two quotes.
  readEscapes() {
    const run = this.take(ESCAPES);
    if (run === null) this.fail('invalid escape');
    let out = '';
    let i = 0;
    while (i < run.length) {
      if (run[i + 1] === 'u') {
        const pair = isHighSurrogate(this.hex(run, i + 2));
        out += pair ? this.surrogatePair(run, i) : this.codeUnit(run, i);
        i += pair ? 12 : 6;
      } else {
        if (!SIMPLE_ESCAPES.has(run[i + 1])) this.fail('invalid escape');
        out += SIMPLE_ESCAPES.get(run[i + 1]);
        i += 2;
      }
    }
    return out;
  }

  hex(run, at) {
    const digits = run.slice(at, at + 4);
    if (!HEX4.test(digits)) this.fail('invalid \\uXXXX escape');
    return Number.parseInt(digits, 16);
  }

  codeUnit(run, at) {
    const code = this.hex(run, at + 2);
    return isLowSurrogate(code) ? '�' : String.fromCharCode(code);
  }

  // A high surrogate escape at `at`, which the low surrogate escape must follow at once.
  surrogatePair(run, at) {
    const high = this.hex(run, at + 2);
    if (run[at + 6] !== '\\' || run[at + 7] !== 'u') this.fail('invalid surrogate pair escape');
    const low = this.hex(run, at + 8);
    if (!isLowSurrogate(low)) this.fail('invalid surrogate pair escape');
    return String.fromCharCode(high, low);
  }
}

/** tokenize(text): the program text's tokens, ending with one `eof` token; a text jq cannot lex is a JqCompileError. */
export function tokenize(text) {
  if (typeof text !== 'string') throw new JqCompileError('a jq program is a string');
  return new Lexer(text).run(false);
}
