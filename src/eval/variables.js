// L05-vars: `$name`, the binder `E as Patterns | Q`, and the unbound-name error (DESIGN.md "Patterns" and "The
// parser"). A `$name` must be bound by an enclosing binder or parameter when it is parsed, else the program does not
// compile (jq-1.8.2's `$name is not defined`). `E as P | Q` runs Q once for each output of E and each binding of the
// patterns to it, on the binder's own input; Q runs to the end of the enclosing query (src/parser.y
// `Expr "as" Patterns '|' Query`). A pattern is `$name` (read here), or one the registry's `pattern` table reads for
// `[` and `{`; several joined by `?//` are read by the `?//` entry, handed the first.

import { JqCompileError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { bindPatterns } from '../core/patterns.js';
import { defineNode, defineSyntax, syntaxOf } from '../core/registry.js';
import { tokenKey } from '../core/syntax.js';

const MARK = true;

/** The JqCompileError of a `$name` that nothing binds; `unbound` says which. */
export function varNotDefined(name) {
  const err = new JqCompileError(`$${name} is not defined`);
  err.unbound = { name: `$${name}` };
  return err;
}

/** One pattern: `$name`, or what the registry's `pattern` table reads for the current token. */
export function parsePattern(p) {
  const token = p.next();
  if (token.type === 'binding') return { kind: 'VarPattern', name: token.value };
  const parse = syntaxOf('pattern', tokenKey(token));
  if (parse === undefined) p.fail('syntax error: a pattern is $name, [...] or {...}');
  return parse(p, token);
}

// Each variable name a pattern binds, without its `$`.
function patternNames(pattern, out) {
  if (pattern === null || pattern === undefined) return out;
  if (pattern.kind === 'VarPattern') out.push(pattern.name);
  for (const element of pattern.elements ?? []) patternNames(element, out);
  for (const entry of pattern.entries ?? []) {
    if (typeof entry.bind === 'string') out.push(entry.bind.replace(/^\$/, ''));
    patternNames(entry.pattern, out);
  }
  return out;
}

/**
 * The patterns after `as` (consumed by the caller): one, or several joined by `?//`. Returns {patterns, scope}:
 * `scope` is the current scope with every variable of every pattern bound.
 */
export function parseBinder(p) {
  const first = parsePattern(p);
  let patterns = [first];
  if (p.at('?//')) {
    const alternatives = syntaxOf('pattern', '?//');
    if (alternatives === undefined) p.fail('syntax error: unexpected ?//');
    patterns = alternatives(p, first);
  }
  let scope = p.scope;
  for (const pattern of patterns) {
    for (const name of patternNames(pattern, [])) scope = scope.withVar(name, MARK);
  }
  return { patterns, scope };
}

defineSyntax('prefix', 'binding', (p, token) => {
  if (!p.scope.hasVar(token.value)) throw varNotDefined(token.value);
  return { kind: 'Var', name: token.value };
});

defineSyntax('infix', 'as', (p, source) => {
  const { patterns, scope } = parseBinder(p);
  p.expect('|');
  const body = p.withScope(scope, () => p.parseQuery());
  return { kind: 'Bind', source, patterns, body };
});

defineNode('Var', function* variable(node, _input, env) {
  yield env.getVar(node.name);
});

defineNode('Bind', function* bind(node, input, env) {
  for (const value of evaluate(node.source, input, env)) {
    yield* bindPatterns(node.patterns, value, env, (bound) => evaluate(node.body, input, bound));
  }
});
