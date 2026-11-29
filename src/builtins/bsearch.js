import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { compare } from '../eval/compare.js';

function bsearch(input, target) {
  if (!Array.isArray(input)) throw typeError(input, 'cannot be searched from');
  let start = 0;
  let end = input.length;
  while (start < end) {
    const mid = start + Math.floor((end - start) / 2);
    const order = compare(target, input[mid]);
    if (order === 0) return mid;
    if (order < 0) end = mid;
    else start = mid + 1;
  }
  return -1 - start;
}

defineBuiltin({ name: 'bsearch', arity: 1, fn: bsearch });
