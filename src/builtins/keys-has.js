// L19-keys-has: the builtins keys, keys_unsorted, has(k) and in(xs). Its row is in DESIGN.md "Leaves". The seed's
// stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it
// whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L19-keys-has';
const stub = () => notImplemented(LEAF);

defineBuiltin({ name: 'keys', arity: 0, fn: stub });
defineBuiltin({ name: 'keys_unsorted', arity: 0, fn: stub });
defineBuiltin({ name: 'has', arity: 1, fn: stub });
defineBuiltin({ name: 'in', arity: 1, fn: stub });
