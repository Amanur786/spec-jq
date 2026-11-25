// L18-type-length: the builtins type, length (every type, numbers included) and utf8bytelength. Its row is in
// DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's
// pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L18-type-length';
const stub = () => notImplemented(LEAF);

defineBuiltin({ name: 'type', arity: 0, fn: stub });
defineBuiltin({ name: 'length', arity: 0, fn: stub });
defineBuiltin({ name: 'utf8bytelength', arity: 0, fn: stub });
