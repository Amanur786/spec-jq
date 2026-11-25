// L57-formats: `@name`, `@name "...\(e)..."`, the builtin format(f), and the formats @text, @json, @html, @uri and
// @urid. Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin, defineFormat, defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L57-formats';
const raise = () => notImplemented(LEAF);
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineSyntax('prefix', 'format', raise);
defineNode('Format', raise);
defineBuiltin({ name: 'format', arity: 1, gen: stub });
defineFormat('text', raise);
defineFormat('json', raise);
defineFormat('html', raise);
defineFormat('uri', raise);
defineFormat('urid', raise);
