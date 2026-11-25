// L15-try: `try E`, `try E catch H`, the postfix `?`, and the builtins `error` and `error(msg)`. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's
// pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin, defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L15-try';
const stub = () => notImplemented(LEAF);

defineSyntax('prefix', 'try', stub);
defineSyntax('postfix', '?', stub);
defineNode('Try', stub);
defineBuiltin({ name: 'error', arity: 0, fn: stub });
defineBuiltin({ name: 'error', arity: 1, fn: stub });
