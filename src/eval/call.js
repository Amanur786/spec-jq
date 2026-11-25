// L12-call: calls, `name` and `name(a; b)`, `true`, `false` and `null`, name and arity resolution at compile time,
// the builtin calling conventions (DESIGN.md "Builtins"), and the builtins `empty` and `not`. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the
// leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin, defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L12-call';
const stub = () => notImplemented(LEAF);

defineSyntax('prefix', 'ident', stub);
defineNode('Call', stub);
defineBuiltin({ name: 'empty', arity: 0, fn: stub });
defineBuiltin({ name: 'not', arity: 0, fn: stub });
