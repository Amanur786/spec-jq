// L49-fromjson: jq-1.8.2's JSON text parser, the non-streaming path of src/jv_parse.c ported byte for byte, so it
// accepts what jq accepts and raises jq's messages at jq's line and column (a column counts bytes, a newline starts a
// line at column 0).
//
// The parser is jq's state machine, not a recursive descent: a stack of open arrays, objects and pending object keys,
// and `next`, the value just read. So nesting costs no JS stack, and jq's depth limit (10000 open entries on the
// stack, a pending key counting as one) is kept exactly. A literal (true, false, null, a number) is a run of bytes
// that are no whitespace, structure or quote, checked when the byte after it arrives (or at the end). A value is
// produced once the stack is empty and `next` holds one, which jv_parse_sized asks for twice: a second value is
// "Unexpected extra JSON values", and an error before it is that error.

import { newObject } from '../../core/value.js';
import { decodeString, readNumber, tokenText, utf8Bytes } from './text.js';

const NONE = Symbol('no value');
const PRODUCED = Symbol('output produced');
const MAX_PARSING_DEPTH = 10000;
const BOM = [0xef, 0xbb, 0xbf];

const NORMAL = 0;
const STRING = 1;
const STRING_ESCAPE = 2;

const QUOTE = 0x22;
const BACKSLASH = 0x5c;
const NEWLINE = 0x0a;
const WHITESPACE = new Set([0x20, 0x09, 0x0d, 0x0a]);
const STRUCTURE = new Set([0x5b, 0x2c, 0x5d, 0x7b, 0x3a, 0x7d]);

const KEYWORDS = new Map([
  ['t', ['true', true]],
  ['f', ['false', false]],
]);

const isKey = (entry) => typeof entry === 'string';
const isArray = (entry) => Array.isArray(entry);
const isObject = (entry) => entry !== undefined && !isKey(entry) && !isArray(entry);

class Parser {
  constructor(bytes, start, number) {
    this.bytes = bytes;
    this.pos = start;
    this.number = number;
    this.stack = [];
    this.next = NONE;
    this.out = NONE;
    this.token = [];
    this.line = 1;
    this.column = 0;
    this.state = NORMAL;
    this.eof = false;
  }

  top() {
    return this.stack[this.stack.length - 1];
  }

  // value(): `v` becomes `next`, unless a value is waiting there already.
  value(v) {
    if (this.next !== NONE) return 'Expected separator between values';
    this.next = v;
    return null;
  }

  checkDone() {
    if (this.stack.length !== 0 || this.next === NONE) return false;
    this.out = this.next;
    this.next = NONE;
    return true;
  }

  open(container) {
    if (this.stack.length >= MAX_PARSING_DEPTH) return 'Exceeds depth limit for parsing';
    if (this.next !== NONE) return 'Expected separator between values';
    this.stack.push(container);
    return null;
  }

  colon() {
    if (this.next === NONE) return "Expected string key before ':'";
    if (!isObject(this.top())) return "':' not as part of an object";
    if (!isKey(this.next)) return 'Object keys must be strings';
    this.stack.push(this.next);
    this.next = NONE;
    return null;
  }

  // The pending key on top of the stack gets `next` in the object below it.
  setMember() {
    const key = this.stack.pop();
    this.top()[key] = this.next;
    this.next = NONE;
  }

  comma() {
    if (this.next === NONE) return "Expected value before ','";
    if (this.stack.length === 0) return "',' not as part of an object or array";
    const top = this.top();
    if (isArray(top)) {
      top.push(this.next);
      this.next = NONE;
    } else if (isKey(top)) {
      this.setMember();
    } else {
      return 'Objects must consist of key:value pairs';
    }
    return null;
  }

  closeArray() {
    const top = this.top();
    if (!isArray(top)) return "Unmatched ']'";
    if (this.next !== NONE) top.push(this.next);
    else if (top.length !== 0) return 'Expected another array element';
    this.next = this.stack.pop();
    return null;
  }

  closeObject() {
    if (this.stack.length === 0) return "Unmatched '}'";
    if (this.next !== NONE) {
      if (!isKey(this.top())) return 'Objects must consist of key:value pairs';
      this.setMember();
    } else {
      if (!isObject(this.top())) return "Unmatched '}'";
      if (Object.keys(this.top()).length !== 0) return 'Expected another key-value pair';
    }
    this.next = this.stack.pop();
    return null;
  }

  // parse_token: one structure byte.
  structure(ch) {
    switch (ch) {
      case 0x5b:
        return this.open([]);
      case 0x7b:
        return this.open(newObject());
      case 0x3a:
        return this.colon();
      case 0x2c:
        return this.comma();
      case 0x5d:
        return this.closeArray();
      default:
        return this.closeObject();
    }
  }

  // check_literal: the pending literal token, if any, becomes `next`.
  checkLiteral() {
    if (this.token.length === 0) return null;
    const text = tokenText(this.token);
    const bytes = this.token;
    let keyword = KEYWORDS.get(text[0]);
    if (bytes[0] === 0x27) return "Invalid string literal; expected \", but got '";
    if (bytes[0] === 0x6e && bytes.length > 1 && bytes[1] === 0x75) keyword = ['null', null];
    let error;
    if (keyword !== undefined) {
      const [pattern, v] = keyword;
      if (bytes.length !== pattern.length || text !== pattern) return 'Invalid literal';
      error = this.value(v);
    } else {
      const n = this.number(text);
      if (n === undefined) return 'Invalid numeric literal';
      error = this.value(n);
    }
    if (error !== null) return error;
    this.token = [];
    return null;
  }

  // found_string: the string token just closed becomes `next`.
  foundString() {
    const decoded = decodeString(this.token);
    if (decoded.error !== undefined) return decoded.error;
    const error = this.value(decoded.text);
    if (error !== null) return error;
    this.token = [];
    return null;
  }

  scanNormal(ch) {
    let answer = null;
    const literal = !WHITESPACE.has(ch) && !STRUCTURE.has(ch) && ch !== QUOTE;
    if (!literal) {
      const error = this.checkLiteral();
      if (error !== null) return error;
      if (this.checkDone()) answer = PRODUCED;
    }
    if (literal) {
      this.token.push(ch);
    } else if (ch === QUOTE) {
      this.state = STRING;
    } else if (STRUCTURE.has(ch)) {
      const error = this.structure(ch);
      if (error !== null) return error;
    }
    return this.checkDone() ? PRODUCED : answer;
  }

  // scan: one byte. null, PRODUCED when a value is complete (in `out`), or a message.
  scan(ch) {
    this.column += 1;
    if (ch === NEWLINE) {
      this.line += 1;
      this.column = 0;
    }
    if (this.state === NORMAL) return this.scanNormal(ch);
    if (ch === QUOTE && this.state === STRING) {
      const error = this.foundString();
      if (error !== null) return error;
      this.state = NORMAL;
      return this.checkDone() ? PRODUCED : null;
    }
    this.token.push(ch);
    this.state = ch === BACKSLASH && this.state === STRING ? STRING_ESCAPE : STRING;
    return null;
  }

  at(message) {
    return { error: `${message} at line ${this.line}, column ${this.column}` };
  }

  atEof(message) {
    return { error: `${message} at EOF at line ${this.line}, column ${this.column}` };
  }

  // The end of the text: the last value, nothing (null), or the message for what is left open.
  finish() {
    this.eof = true;
    if (this.state !== NORMAL) return this.atEof('Unfinished string');
    const error = this.checkLiteral();
    if (error !== null) return this.atEof(error);
    if (this.stack.length !== 0) return this.atEof('Unfinished JSON term');
    const v = this.next;
    this.next = NONE;
    return v === NONE ? null : { value: v };
  }

  // jv_parser_next: {value}, {error} or null when the text holds no more.
  nextValue() {
    if (this.eof) return null;
    while (this.pos < this.bytes.length) {
      const answer = this.scan(this.bytes[this.pos]);
      this.pos += 1;
      if (answer === PRODUCED) {
        const v = this.out;
        this.out = NONE;
        return { value: v };
      }
      if (answer !== null) {
        this.eof = true;
        return this.at(answer);
      }
    }
    return this.finish();
  }
}

// Where the text starts once a UTF-8 byte order mark is skipped, or -1 for a malformed one (jv_parser_set_buf).
function bomEnd(bytes) {
  let i = 0;
  while (i < BOM.length && i < bytes.length) {
    if (bytes[i] !== BOM[i]) return i === 0 ? 0 : -1;
    i += 1;
  }
  return i;
}

/**
 * jv_parse_sized before its "(while parsing ...)" suffix: {value} for a text of exactly one JSON value, else {error}
 * with jq's message. `number(text)` reads a numeric token (readNumber by default) and gives undefined for no number.
 */
export function parseText(text, number = readNumber) {
  const bytes = utf8Bytes(text);
  const start = bomEnd(bytes);
  if (start < 0) return { error: 'Malformed BOM' };
  const parser = new Parser(bytes, start, number);
  const first = parser.nextValue();
  if (first === null) return { error: 'Expected JSON value' };
  if (first.error !== undefined) return first;
  const second = parser.nextValue();
  if (second === null) return first;
  return second.error !== undefined ? second : { error: 'Unexpected extra JSON values' };
}
