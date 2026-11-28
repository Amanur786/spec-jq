// L03-parser: the parser core (DESIGN.md "The parser"). A Pratt parser over core/syntax.js's binding powers that holds
// no construct of its own but the Binary operators: every prefix, statement, postfix and infix parse function comes
// from the registry, and is handed this parser object `p`.

import { JqCompileError } from '../core/errors.js';
import { syntaxOf } from '../core/registry.js';
import { BINARY_OPERATORS, BINDING_POWER, POSTFIX_POWER, STATEMENT_POWER, tokenKey } from '../core/syntax.js';

function isPunct(token, text) {
  return token.type === 'punct' && token.value === text;
}

// The binding power of `token` as an infix operator, or undefined when it is none.
function powerOf(token) {
  if (token.type !== 'punct' && token.type !== 'keyword') return undefined;
  return Object.hasOwn(BINDING_POWER, token.value) ? BINDING_POWER[token.value] : undefined;
}

function describe(token) {
  return token.type === 'eof' ? 'the end of the program' : `${token.type} ${JSON.stringify(token.value)}`;
}

class Parser {
  constructor(tokens, scope) {
    this.tokens = tokens;
    this.pos = 0;
    this.scope = scope;
  }

  /** The token `n` ahead, without consuming it (the last token, `eof`, stands for every one past it). */
  peek(n = 0) {
    return this.tokens[Math.min(this.pos + n, this.tokens.length - 1)];
  }

  /** Consumes and returns the current token. */
  next() {
    const token = this.peek();
    if (this.pos < this.tokens.length - 1) this.pos += 1;
    return token;
  }

  /** Whether the current token's key is `key`. */
  at(key) {
    return tokenKey(this.peek()) === key;
  }

  /** Consumes and returns the current token when its key is `key`, else null. */
  accept(key) {
    return this.at(key) ? this.next() : null;
  }

  /** Consumes and returns the current token, whose key must be `key`. */
  expect(key) {
    if (!this.at(key)) this.fail(`expected ${key}, not ${describe(this.peek())}`);
    return this.next();
  }

  fail(message) {
    throw new JqCompileError(`syntax error: ${message} (line ${this.peek().line})`);
  }

  /** A whole query: statements, `|` and `,`, up to a closing token. */
  parseQuery() {
    return this.parseExpr(0);
  }

  /** One term with its suffixes. */
  parsePostfix() {
    return this.parseExpr(POSTFIX_POWER);
  }

  /** The right operand of the infix `token`, by its power and associativity. */
  parseRight(token) {
    const power = powerOf(token);
    if (power === undefined) this.fail(`${describe(token)} is no operator`);
    return this.parseExpr(power.assoc === 'right' ? power.bp - 1 : power.bp);
  }

  /** A whole query from another token list (an interpolation's), in the current scope. */
  parseTokens(tokens) {
    const inner = new Parser(tokens, this.scope);
    const node = inner.parseQuery();
    inner.expect('eof');
    return node;
  }

  /** Runs `fn` with `env` as the compile-time scope, then restores the scope it found. */
  withScope(env, fn) {
    const saved = this.scope;
    this.scope = env;
    try {
      return fn();
    } finally {
      this.scope = saved;
    }
  }

  /** An expression whose operators bind tighter than `minBp`. */
  parseExpr(minBp) {
    const token = this.peek();
    const statement = syntaxOf('statement', tokenKey(token));
    if (statement !== undefined && minBp <= STATEMENT_POWER) {
      this.next();
      return statement(this, token);
    }
    return this.parseInfix(this.parseSuffixes(this.parsePrefix()), minBp);
  }

  parsePrefix() {
    const token = this.next();
    const prefix = syntaxOf('prefix', tokenKey(token));
    if (prefix === undefined) this.fail(`unexpected ${describe(token)}`);
    const node = prefix(this, token);
    // A bare `.` before a string is `."name"` on the identity.
    if (isPunct(token, '.') && this.peek().type === 'string') return this.suffix('dotstring', node, this.next());
    return node;
  }

  suffix(key, left, token) {
    const postfix = syntaxOf('postfix', key);
    if (postfix === undefined) this.fail(`unexpected ${describe(token)}`);
    return postfix(this, left, token);
  }

  // The suffix that starts at `token`, the current one, read onto `left`; undefined when no suffix starts there.
  parseSuffix(left, token) {
    if (token.type === 'field') return this.suffix('field', left, this.next());
    if (isPunct(token, '?')) return this.suffix('?', left, this.next());
    if (isPunct(token, '.') && this.peek(1).type === 'string') {
      this.next();
      return this.suffix('dotstring', left, this.next());
    }
    if (isPunct(token, '.') && isPunct(this.peek(1), '[')) this.next();
    if (!isPunct(this.peek(), '[')) return undefined;
    const bracket = this.next();
    return this.accept(']') === null ? this.suffix('[', left, bracket) : this.suffix('[]', left, bracket);
  }

  parseSuffixes(term) {
    let left = term;
    for (let node = left; node !== undefined; node = this.parseSuffix(left, this.peek())) left = node;
    return left;
  }

  // The infix operators after `first` that bind tighter than `minBp`.
  parseInfix(first, minBp) {
    let left = first;
    let closed = null;
    for (;;) {
      const token = this.peek();
      const power = powerOf(token);
      if (power === undefined || power.bp <= minBp) return left;
      if (power.bp === closed) this.fail(`${describe(token)} cannot follow an operator of its own power`);
      closed = power.assoc === 'none' ? power.bp : null;
      this.next();
      left = this.infix(left, token);
    }
  }

  infix(left, token) {
    if (BINARY_OPERATORS.has(token.value)) {
      return { kind: 'Binary', op: token.value, left, right: this.parseRight(token) };
    }
    const parse = syntaxOf('infix', token.value);
    if (parse === undefined) this.fail(`unexpected ${describe(token)}`);
    return parse(this, left, token);
  }
}

/**
 * parseProgram(tokens, scope): the AST of a whole program; `scope`, an Env, names what is already defined (a jq-coded
 * builtin's parameters). A program jq refuses, one with no query among them, is a JqCompileError.
 */
export function parseProgram(tokens, scope) {
  const parser = new Parser(tokens, scope);
  const node = parser.parseQuery();
  parser.expect('eof');
  return node;
}
