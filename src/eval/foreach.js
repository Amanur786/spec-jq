// L22-foreach: `foreach SOURCE as $x (INIT; UPDATE; EXTRACT)` and its two-argument form. Its row is in DESIGN.md
// "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull
// request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L22-foreach';
const stub = () => notImplemented(LEAF);

defineSyntax('prefix', 'foreach', stub);
defineNode('Foreach', stub);
