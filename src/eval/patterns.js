// L24-destructure: array and object patterns after `as`, in reduce and in foreach. Its row is in DESIGN.md "Leaves";
// the pattern shapes are in DESIGN.md "Patterns". The seed's stub: everything it registers throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { definePattern, defineSyntax } from '../core/registry.js';

const LEAF = 'L24-destructure';
const stub = () => notImplemented(LEAF);

defineSyntax('pattern', '[', stub);
defineSyntax('pattern', '{', stub);
definePattern('ArrayPattern', stub);
definePattern('ObjectPattern', stub);
