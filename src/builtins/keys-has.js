import { JqError } from '../core/errors.js';
import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { hasKey, isObject, typeOf } from '../core/value.js';

function compareKeys(a, b) {
  let offset = 0;
  while (offset < a.length && offset < b.length) {
    const left = a.codePointAt(offset);
    const right = b.codePointAt(offset);
    if (left !== right) return left - right;
    offset += left > 0xffff ? 2 : 1;
  }
  return a.length - b.length;
}

function keys(input, sorted) {
  if (Array.isArray(input)) return input.map((_, index) => index);
  if (!isObject(input)) throw typeError(input, 'has no keys');
  const names = Object.keys(input);
  return sorted ? names.sort(compareKeys) : names;
}

function has(container, key) {
  if (container === null) return false;
  const containerType = typeOf(container);
  const keyType = typeOf(key);
  if (containerType === 'object' && keyType === 'string') return hasKey(container, key);
  if (containerType === 'array' && keyType === 'number') {
    // jq truncates fractional indices toward zero for membership checks.
    const index = Math.trunc(key);
    return index >= 0 && index < container.length;
  }
  throw new JqError(`Cannot check whether ${containerType} has a ${keyType} key`);
}

defineBuiltin({ name: 'keys', arity: 0, fn: (input) => keys(input, true) });
defineBuiltin({ name: 'keys_unsorted', arity: 0, fn: (input) => keys(input, false) });
defineBuiltin({ name: 'has', arity: 1, fn: has });
defineBuiltin({ name: 'in', arity: 1, fn: (key, container) => has(container, key) });
