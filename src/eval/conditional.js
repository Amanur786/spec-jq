// L14-if: `if C then A elif C2 then B else D end`, the optional else, every output of the condition. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's
// pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L14-if';
const stub = () => notImplemented(LEAF);

defineSyntax('prefix', 'if', stub);
defineNode('If', stub);
