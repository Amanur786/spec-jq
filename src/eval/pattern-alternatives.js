// L25-destructure-alt: destructuring alternatives `?//`.

import { JqError } from '../core/errors.js';
import { destructure } from '../core/patterns.js';
import { definePattern, defineSyntax, syntaxOf } from '../core/registry.js';
import { tokenKey } from '../core/syntax.js';

function bindAllNull(pattern, env) {
  let out = env;
  if (pattern.kind === 'VarPattern') return out.withVar(pattern.name, null);
  if (pattern.kind === 'ArrayPattern') {
    for (const el of pattern.elements) out = bindAllNull(el, out);
    return out;
  }
  if (pattern.kind === 'ObjectPattern') {
    for (const entry of pattern.entries) {
      if (entry.bind !== null) out = out.withVar(entry.bind, null);
      if (entry.pattern !== null) out = bindAllNull(entry.pattern, out);
    }
  }
  return out;
}

function parseAltAtom(p) {
  const tok = p.peek();
  const key = tokenKey(tok);
  if (key === 'binding') {
    p.next();
    return { kind: 'VarPattern', name: tok.value };
  }
  const fn = syntaxOf('pattern', key);
  if (fn !== undefined && key !== '?//') {
    p.next();
    return fn(p, tok);
  }
  p.fail(`Expected pattern after ?//, got ${key} at line ${tok.line}`);
}

function parseAlternatives(p, first) {
  const list = [first];
  while (p.accept('?//')) {
    list.push(parseAltAtom(p));
  }
  return list;
}

function* bindAlternatives(patterns, value, env, body) {
  let baseEnv = env;
  for (const pat of patterns) baseEnv = bindAllNull(pat, baseEnv);
  const last = patterns.length - 1;
  for (let i = 0; i <= last; i += 1) {
    try {
      for (const bound of destructure(patterns[i], value, baseEnv)) {
        yield* body(bound);
      }
      return;
    } catch (err) {
      if (!(err instanceof JqError) || i === last) throw err;
    }
  }
}

defineSyntax('pattern', '?//', parseAlternatives);
definePattern('Alternatives', bindAlternatives);
