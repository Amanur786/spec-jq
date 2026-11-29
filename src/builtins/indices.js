// L46-indices (claim group G05-indices): the builtin indices($i), jq-1.8.2's own definition
//
//   def indices($i): if type == "array" and ($i|type) == "array" then .[$i]
//     elif type == "array" then .[[$i]]
//     elif type == "string" and ($i|type) == "string" then _strindices($i)
//     else .[$i] end;
//
// so an array answers the starts of every occurrence of the key — of a whole sub-array when the key is an array, of the
// one value when it is not — overlapping occurrences included; a string with a string key answers the code-point starts
// of every occurrence, an empty key answering none; and anything else is the plain index `.[$i]`, `null` for a null, the
// member for an object, and its own refusal for a string or an array indexed by something it cannot take.

import { typeOf } from '../core/value.js';
import { defineBuiltin } from '../core/registry.js';
import { indexValue } from '../eval/access.js';

/** The code-point starts of `part` in `text`, overlapping ones included; none for an empty `part`. */
function occurrences(text, part) {
  const characters = [...text];
  const needle = [...part];
  const starts = [];
  if (needle.length === 0) return starts;
  for (let start = 0; start + needle.length <= characters.length; start += 1) {
    let matched = true;
    for (let offset = 0; offset < needle.length && matched; offset += 1) {
      matched = characters[start + offset] === needle[offset];
    }
    if (matched) starts.push(start);
  }
  return starts;
}

/** jq's indices($i): the starts of every occurrence, or `.[$i]` where the input is neither an array nor a string. */
export function indicesOf(input, key) {
  if (Array.isArray(input)) return indexValue(input, Array.isArray(key) ? key : [key]);
  if (typeof input === 'string' && typeOf(key) === 'string') return occurrences(input, key);
  return indexValue(input, key);
}

defineBuiltin({ name: 'indices', arity: 1, fn: indicesOf });
