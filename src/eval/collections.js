// L08-collections: construction, arrays `[...]` and objects `{...}` with every key form jq takes. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the
// leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L08-collections';
const stub = () => notImplemented(LEAF);

defineSyntax('prefix', '[', stub);
defineSyntax('prefix', '{', stub);
defineNode('ArrayCons', stub);
defineNode('ObjectCons', stub);
