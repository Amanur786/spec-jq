// L04-basics: the basic filters (DESIGN.md "Leaves"): `.`, `|`, `,`, parentheses, number and string literals, and
// string interpolation. A string is a Template node whose parts are text and the nodes of its interpolations.

import { dump } from '../core/dump.js';
import { evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';

/**
 * parseTemplate(p, token, wrap): the Template node of a string token; `wrap(node)` wraps each interpolation's node
 * (the identity for a plain string; a format leaf pipes each into its Format node).
 */
export function parseTemplate(p, token, wrap) {
  const parts = token.value.map((part) => (typeof part === 'string' ? part : wrap(p.parseTokens(part))));
  return { kind: 'Template', parts };
}

/**
 * renderText(value): a value as string interpolation and `tostring` write it: a string as it is, anything else as
 * its jq JSON text (core/dump.js).
 */
export function renderText(value) {
  return typeof value === 'string' ? value : dump(value);
}

function parseGroup(p) {
  const node = p.parseQuery();
  p.expect(')');
  return node;
}

function* evaluatePipe(node, input, env) {
  for (const value of evaluate(node.left, input, env)) yield* evaluate(node.right, value, env);
}

function* evaluateComma(node, input, env) {
  yield* evaluate(node.left, input, env);
  yield* evaluate(node.right, input, env);
}

// Every text of the first `count` parts. jq adds a string's parts up left to right, and its `+` runs the right side
// outermost, so a later interpolation's outputs are outermost and the first one's vary fastest.
function* renderParts(parts, count, input, env) {
  if (count === 0) {
    yield '';
    return;
  }
  const part = parts[count - 1];
  if (typeof part === 'string') {
    for (const head of renderParts(parts, count - 1, input, env)) yield head + part;
    return;
  }
  for (const value of evaluate(part, input, env)) {
    const text = renderText(value);
    for (const head of renderParts(parts, count - 1, input, env)) yield head + text;
  }
}

defineSyntax('prefix', '.', () => ({ kind: 'Identity' }));
defineSyntax('prefix', 'number', (_p, token) => ({ kind: 'Literal', value: token.value }));
defineSyntax('prefix', 'string', (p, token) => parseTemplate(p, token, (node) => node));
defineSyntax('prefix', '(', parseGroup);
defineSyntax('infix', '|', (p, left, token) => ({ kind: 'Pipe', left, right: p.parseRight(token) }));
defineSyntax('infix', ',', (p, left, token) => ({ kind: 'Comma', left, right: p.parseRight(token) }));
defineNode('Identity', (_node, input) => [input]);
defineNode('Literal', (node) => [node.value]);
defineNode('Pipe', evaluatePipe);
defineNode('Comma', evaluateComma);
defineNode('Template', (node, input, env) => renderParts(node.parts, node.parts.length, input, env));
