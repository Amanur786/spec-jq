import { dumpTrunc } from '../core/dump.js';
import { JqError } from '../core/errors.js';
import { describe, typeError, typeError2 } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { isObject, typeOf } from '../core/value.js';

function flatten(input, depth = Infinity) {
  if (depth === null || typeof depth === 'boolean'
      || (typeof depth === 'number' && (depth < 0 || Number.isNaN(depth)))) {
    throw new JqError('flatten depth must not be negative');
  }

  let items;
  if (Array.isArray(input)) items = input;
  else if (isObject(input)) items = Object.values(input);
  else throw new JqError('Cannot iterate over ' + describe(input));

  const result = [];
  // Keep one cursor per nested array so deep inputs do not use the JavaScript call stack.
  const stack = [{ items, depth, index: 0 }];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    if (frame.index === frame.items.length) {
      stack.pop();
      continue;
    }
    const item = frame.items[frame.index++];
    if (Array.isArray(item) && frame.depth !== 0) {
      if (typeof frame.depth !== 'number') throw typeError2(frame.depth, 1, 'cannot be subtracted');
      stack.push({ items: item, depth: frame.depth - 1, index: 0 });
    } else {
      result.push(item);
    }
  }
  return result;
}

function reverse(input) {
  if (Array.isArray(input)) return input.slice().reverse();
  const type = typeOf(input);
  let length;
  switch (type) {
    case 'boolean':
      throw typeError(input, 'has no length');
    case 'null':
      return [];
    case 'string':
      length = Array.from(input).length;
      break;
    case 'object':
      length = Object.keys(input).length;
      break;
    default:
      length = Math.min(Math.abs(input), Number.MAX_VALUE);
  }
  if (length === 0) return [];
  throw new JqError('Cannot index ' + type + ' with number (' + dumpTrunc(length - 1) + ')');
}

defineBuiltin({ name: 'flatten', arity: 0, fn: input => flatten(input) });
defineBuiltin({ name: 'flatten', arity: 1, fn: flatten });
defineBuiltin({ name: 'reverse', arity: 0, fn: reverse });
