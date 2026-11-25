// L23-label-break: `label $name | Q` and `break $name`. Its row is in DESIGN.md "Leaves". The seed's stub:
// everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L23-label-break';
const stub = () => notImplemented(LEAF);

defineSyntax('statement', 'label', stub);
defineSyntax('prefix', 'break', stub);
defineNode('Label', stub);
defineNode('Break', stub);
