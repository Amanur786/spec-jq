// L13-logic: `and` and `or`, with jq's short-circuit over generators. Its row is in DESIGN.md "Leaves". The seed's
// stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it
// whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L13-logic';
const stub = () => notImplemented(LEAF);

defineSyntax('infix', 'and', stub);
defineSyntax('infix', 'or', stub);
defineNode('And', stub);
defineNode('Or', stub);
