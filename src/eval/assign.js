// L30-assign: plain assignment `a = b`, one whole new value for each output of b. Its row is in DESIGN.md "Leaves".
// The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request
// replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L30-assign';
const stub = () => notImplemented(LEAF);

defineSyntax('infix', '=', stub);
defineNode('Assign', stub);
