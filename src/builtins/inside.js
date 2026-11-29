import { defineBuiltin } from '../core/registry.js';
import { checkContains } from './contains.js';

defineBuiltin({ name: 'inside', arity: 1, fn: (input, other) => checkContains(other, input) });
