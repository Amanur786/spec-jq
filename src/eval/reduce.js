// L17-reduce: `reduce SOURCE as $x (INIT; UPDATE)`. Its row is in DESIGN.md "Leaves". The seed's stub: everything it
// registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L17-reduce';
const stub = () => notImplemented(LEAF);

defineSyntax('prefix', 'reduce', stub);
defineNode('Reduce', stub);
