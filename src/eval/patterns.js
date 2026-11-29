// L24-destructure: array and object patterns share the same matcher through core/patterns.js.

import { evaluate } from '../core/eval.js';
import { definePattern, defineSyntax, syntaxOf } from '../core/registry.js';
import { tokenKey } from '../core/syntax.js';
import { indexValue } from './access.js';
import { parseTemplate } from './basics.js';
import { hasInvalidConstantKey } from './patterns/constant-key.js';

function parsePattern(p) {
  const token = p.next();
  const key = tokenKey(token);
  if (key === 'binding') return { kind: 'VarPattern', name: token.value };
  if (key === '[' || key === '{') return syntaxOf('pattern', key)(p, token);
  p.fail('expected a binding pattern');
}

function parseList(p, parseItem, end) {
  const items = [];
  do {
    items.push(parseItem(p));
  } while (p.accept(','));
  p.expect(end);
  return items;
}

function parseArray(p) {
  return { kind: 'ArrayPattern', elements: parseList(p, parsePattern, ']') };
}

function parseKey(p, token) {
  switch (token.type) {
    case 'keyword':
    case 'ident':
      if (token.type === 'keyword' && token.value === '$__loc__') break;
      return { kind: 'Literal', value: token.value };
    case 'string':
      return parseTemplate(p, token, (node) => node);
    case 'format': {
      const format = { kind: 'Format', name: token.value };
      return parseTemplate(p, p.expect('string'), (node) => ({ kind: 'Pipe', left: node, right: format }));
    }
    case 'punct': {
      if (token.value !== '(') break;
      const key = p.parseQuery();
      p.expect(')');
      if (hasInvalidConstantKey(key)) p.fail('expected a string as object pattern key');
      return key;
    }
  }
  p.fail('expected an object pattern key');
}

function parseEntry(p) {
  const token = p.next();
  if (token.type === 'binding') {
    const bind = token.value;
    const key = { kind: 'Literal', value: bind };
    const pattern = p.accept(':') ? parsePattern(p) : null;
    return { key, bind, pattern };
  }

  const key = parseKey(p, token);
  p.expect(':');
  return { key, bind: null, pattern: parsePattern(p) };
}

function parseObject(p) {
  return { kind: 'ObjectPattern', entries: parseList(p, parseEntry, '}') };
}

function* arrayBindings(elements, index, value, env, bindings) {
  if (index < 0) {
    yield bindings;
    return;
  }
  const item = indexValue(value, index);
  for (const next of collectBindings(elements[index], item, env, bindings)) {
    yield* arrayBindings(elements, index - 1, value, env, next);
  }
}

function* objectBindings(entries, index, value, env, bindings) {
  if (index === entries.length) {
    yield bindings;
    return;
  }
  const { key, bind, pattern } = entries[index];
  for (const name of evaluate(key, value, env)) {
    const item = indexValue(value, name);
    const head = bind === null ? bindings : { name: bind, value: item, next: bindings };
    const matches = pattern === null ? [head] : collectBindings(pattern, item, env, head);
    for (const next of matches) {
      yield* objectBindings(entries, index + 1, value, env, next);
    }
  }
}

function* collectBindings(pattern, value, env, bindings) {
  if (pattern.kind === 'VarPattern') {
    yield { name: pattern.name, value, next: bindings };
  } else if (pattern.kind === 'ArrayPattern') {
    // jq indexes each array starting at the rightmost pattern.
    yield* arrayBindings(pattern.elements, pattern.elements.length - 1, value, env, bindings);
  } else {
    yield* objectBindings(pattern.entries, 0, value, env, bindings);
  }
}

function* matchPattern(pattern, value, env) {
  // Keys see the surrounding scope. The first binding for each name wins in the body.
  for (const bindings of collectBindings(pattern, value, env, null)) {
    let bound = env;
    for (let entry = bindings; entry !== null; entry = entry.next) {
      bound = bound.withVar(entry.name, entry.value);
    }
    yield bound;
  }
}

defineSyntax('pattern', '[', parseArray);
defineSyntax('pattern', '{', parseObject);
definePattern('ArrayPattern', matchPattern);
definePattern('ObjectPattern', matchPattern);
