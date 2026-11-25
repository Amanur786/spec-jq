// L78-sql: the SQL-style builtins INDEX(idx), INDEX(stream; idx), IN(s), IN(source; s), JOIN with two, three and four
// arguments. Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const LEAF = 'L78-sql';
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

defineBuiltin({ name: 'INDEX', arity: 1, gen: stub });
defineBuiltin({ name: 'INDEX', arity: 2, gen: stub });
defineBuiltin({ name: 'IN', arity: 1, gen: stub });
defineBuiltin({ name: 'IN', arity: 2, gen: stub });
defineBuiltin({ name: 'JOIN', arity: 2, gen: stub });
defineBuiltin({ name: 'JOIN', arity: 3, gen: stub });
defineBuiltin({ name: 'JOIN', arity: 4, gen: stub });
