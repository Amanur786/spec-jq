import { defineBuiltin } from '../core/registry.js';

// jq's definition accepts NaN as a number that is not infinite.
defineBuiltin({ name: 'isfinite', arity: 0, params: [], body: 'type == "number" and (isinfinite | not)' });
defineBuiltin({ name: 'finites', arity: 0, params: [], body: 'select(isfinite)' });
defineBuiltin({ name: 'normals', arity: 0, params: [], body: 'select(isnormal)' });
