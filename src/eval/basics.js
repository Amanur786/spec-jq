// L04-basics: the basic filters, `.`, `|`, `,`, parentheses, number and string literals, string interpolation. Its
// row is in DESIGN.md "Leaves". The seed's stub: everything it registers and exports throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L04-basics';
const stub = () => notImplemented(LEAF);

defineSyntax('prefix', '.', stub);
defineSyntax('prefix', 'number', stub);
defineSyntax('prefix', 'string', stub);
defineSyntax('prefix', '(', stub);
defineSyntax('infix', '|', stub);
defineSyntax('infix', ',', stub);
defineNode('Identity', stub);
defineNode('Literal', stub);
defineNode('Pipe', stub);
defineNode('Comma', stub);
defineNode('Template', stub);

// parseTemplate(p, token, wrap): the Template node of a string token; `wrap(node)` wraps each interpolation's node
// (the identity for a plain string; a format leaf pipes each into its Format node).
export function parseTemplate() {
  return notImplemented(LEAF);
}

// renderText(value): a value as string interpolation and `tostring` write it: a string as it is, anything else as
// its jq JSON text (core/dump.js).
export function renderText() {
  return notImplemented(LEAF);
}
