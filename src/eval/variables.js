// L05-vars: variables, `$name` and `E as $name | Q`, and the compile error of an unbound name. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers and exports throws this leaf's not-implemented
// JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L05-vars';
const stub = () => notImplemented(LEAF);

defineSyntax('prefix', 'binding', stub);
defineSyntax('infix', 'as', stub);
defineNode('Var', stub);
defineNode('Bind', stub);

// parseBinder(p): the patterns after `as`, an array of one pattern or of `?//` alternatives; a `$name` pattern is
// read here, the `[` and `{` forms and `?//` through the registry's pattern table.
export function parseBinder() {
  return notImplemented(LEAF);
}
