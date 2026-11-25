// L25-destructure-alt: destructuring alternatives `?//`, the next pattern tried when one fails or its body errors,
// every pattern's variables bound. Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws
// this leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { definePattern, defineSyntax } from '../core/registry.js';

const LEAF = 'L25-destructure-alt';
const stub = () => notImplemented(LEAF);

defineSyntax('pattern', '?//', stub);
definePattern('Alternatives', stub);
