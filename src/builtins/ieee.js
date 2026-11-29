import { defineBuiltin } from '../core/registry.js';

const MIN_NORMAL = 2 ** -1022;

defineBuiltin({ name: 'infinite', arity: 0, fn: () => Infinity });
defineBuiltin({ name: 'nan', arity: 0, fn: () => NaN });
defineBuiltin({ name: 'isinfinite', arity: 0, fn: (value) => value === Infinity || value === -Infinity });
defineBuiltin({ name: 'isnan', arity: 0, fn: Number.isNaN });
defineBuiltin({ name: 'isnormal', arity: 0, fn: (value) => Number.isFinite(value) && Math.abs(value) >= MIN_NORMAL });
