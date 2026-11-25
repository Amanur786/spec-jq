// L20-map-select: the builtins map(f), select(f) and the type selectors arrays, objects, iterables, booleans,
// numbers, strings, nulls, values and scalars. Its row is in DESIGN.md "Leaves". The seed's stub: everything it
// registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L20-map-select';
const stub = () => notImplemented(LEAF);

defineBuiltin({ name: 'map', arity: 1, fn: stub });
defineBuiltin({ name: 'select', arity: 1, fn: stub });
defineBuiltin({ name: 'arrays', arity: 0, fn: stub });
defineBuiltin({ name: 'objects', arity: 0, fn: stub });
defineBuiltin({ name: 'iterables', arity: 0, fn: stub });
defineBuiltin({ name: 'booleans', arity: 0, fn: stub });
defineBuiltin({ name: 'numbers', arity: 0, fn: stub });
defineBuiltin({ name: 'strings', arity: 0, fn: stub });
defineBuiltin({ name: 'nulls', arity: 0, fn: stub });
defineBuiltin({ name: 'values', arity: 0, fn: stub });
defineBuiltin({ name: 'scalars', arity: 0, fn: stub });
