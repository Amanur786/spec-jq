// L16-def: `def name: body;` and `def name(f; $x): body;`, filter and `$` parameters, closures, recursion,
// shadowing and arity overloading. Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws
// this leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L16-def';
const stub = () => notImplemented(LEAF);

defineSyntax('statement', 'def', stub);
defineNode('FuncDef', stub);
