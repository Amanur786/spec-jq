// L54-split-join: the builtins split(s) on a plain string separator and join(s).
//
// split(s) is jq's jv_string_split: both the input and the separator must be strings (`split input and separator must
// be strings`), the separator is matched as the plain text it is, and an empty separator splits into code points, one
// per character, the astral ones whole. Every empty field is kept, at both ends included.
//
// join(s) is jq's own definition — `reduce .[] as $i (null; (if . == null then "" else . + $s end) + ($i | if
// . == null then "" elif type == "string" then . elif (type == "number" or type == "boolean") then tostring else .
// end)) // ""` — so it walks an array's items and an object's values, writes null as nothing, numbers and booleans as
// tostring writes them, puts the separator only between items that follow a first one, and lets jq's own `+` refuse a
// value it cannot join with, `string ("a,") and array ([1]) cannot be added`. An empty array joins to "".

import { JqError } from '../core/errors.js';
import { describe } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { isObject, typeOf } from '../core/value.js';
import { add } from '../eval/additive.js';
import { renderText } from '../eval/basics.js';

/** The values `.[]` walks: an array's items, an object's values, and nothing else. */
function itemsOf(input) {
  if (Array.isArray(input)) return input;
  if (isObject(input)) return Object.values(input);
  throw new JqError(`Cannot iterate over ${describe(input)}`);
}

/** What `join` writes for one item: nothing for null, the text of a scalar, and the item itself otherwise. */
function joinable(value) {
  const kind = typeOf(value);
  if (kind === 'null') return '';
  if (kind === 'number' || kind === 'boolean') return renderText(value);
  return value;
}

function split(input, separator) {
  if (typeof input !== 'string' || typeof separator !== 'string') {
    throw new JqError('split input and separator must be strings');
  }
  if (separator !== '') return input === '' ? [] : input.split(separator);
  return [...input];
}

function join(input, separator) {
  let accumulated = null;
  for (const value of itemsOf(input)) {
    const head = accumulated === null ? '' : add(accumulated, separator);
    accumulated = add(head, joinable(value));
  }
  return accumulated === null ? '' : accumulated;
}

defineBuiltin({ name: 'split', arity: 1, fn: split });
defineBuiltin({ name: 'join', arity: 1, fn: join });
