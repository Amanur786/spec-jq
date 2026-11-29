import { JqError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { describe } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { isObject, truthy } from '../core/value.js';

function* evalMap(input, [f]) {
  if (!Array.isArray(input) && !isObject(input)) {
    throw new JqError(`Cannot iterate over ${describe(input)}`);
  }
  const items = Array.isArray(input) ? input : Object.values(input);
  const out = [];
  for (const item of items) {
    for (const mapped of evaluate(f.node, item, f.env)) out.push(mapped);
  }
  yield out;
}

function* evalSelect(input, [f]) {
  for (const cond of evaluate(f.node, input, f.env)) {
    if (truthy(cond)) yield input;
  }
}

function typeSelector(predicate) {
  return function* (input) {
    if (predicate(input)) yield input;
  };
}

defineBuiltin({ name: 'map', arity: 1, gen: evalMap });
defineBuiltin({ name: 'select', arity: 1, gen: evalSelect });
defineBuiltin({ name: 'arrays', arity: 0, gen: typeSelector((v) => Array.isArray(v)) });
defineBuiltin({ name: 'objects', arity: 0, gen: typeSelector((v) => isObject(v)) });
defineBuiltin({ name: 'iterables', arity: 0, gen: typeSelector((v) => Array.isArray(v) || isObject(v)) });
defineBuiltin({ name: 'booleans', arity: 0, gen: typeSelector((v) => typeof v === 'boolean') });
defineBuiltin({ name: 'numbers', arity: 0, gen: typeSelector((v) => typeof v === 'number') });
defineBuiltin({ name: 'strings', arity: 0, gen: typeSelector((v) => typeof v === 'string') });
defineBuiltin({ name: 'nulls', arity: 0, gen: typeSelector((v) => v === null) });
defineBuiltin({ name: 'values', arity: 0, gen: typeSelector((v) => v !== null) });
defineBuiltin({ name: 'scalars', arity: 0, gen: typeSelector((v) => !Array.isArray(v) && !isObject(v)) });
