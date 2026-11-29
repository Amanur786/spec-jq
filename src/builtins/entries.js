// L38-entries (claim group G02-entries): the builtins to_entries and from_entries (DESIGN.md "Leaves"), after
// jq-1.8.2's definitions (src/builtin.jq, MIT licence):
//
//   def to_entries: [keys_unsorted[] as $k | {key: $k, value: .[$k]}];
//   def from_entries: map({ (.key // .Key // .name // .Name): if has("value") then .value else .Value end })
//     | add // {};
//
// So to_entries takes an array too (its keys are its indices), and from_entries reads each entry with jq's own
// indexing, `//`, `has` and object construction: the first of key, Key, name, Name that is neither null nor false
// (else Name as it is), which must be a string, and `value` when the entry has that key, else `Value`.
// Exports toEntries and fromEntries for L39-with-entries.

import { JqError } from '../core/errors.js';
import { describe } from '../core/messages.js';
import { builtinOf, defineBuiltin } from '../core/registry.js';
import { objectOf, truthy } from '../core/value.js';
import { indexValue } from '../eval/access.js';
import { entriesOf } from '../eval/iterate.js';

/** jq's to_entries of `input`: one {key, value} object for each key of an object or index of an array. */
export function toEntries(input) {
  const keys = builtinOf('keys_unsorted', 0).fn(input);
  return keys.map((key) => objectOf([['key', key], ['value', indexValue(input, key)]]));
}

const KEY_NAMES = ['key', 'Key', 'name'];

function entryKey(entry) {
  for (const name of KEY_NAMES) {
    const key = indexValue(entry, name);
    if (truthy(key)) return key;
  }
  return indexValue(entry, 'Name');
}

/** jq's from_entries of `input`: the object of its entries, a later entry's key replacing an earlier one's. */
export function fromEntries(input) {
  const pairs = [];
  for (const [, entry] of entriesOf(input)) {
    const key = entryKey(entry);
    if (typeof key !== 'string') throw new JqError(`Cannot use ${describe(key)} as object key`);
    const hasValue = builtinOf('has', 1).fn(entry, 'value');
    pairs.push([key, indexValue(entry, hasValue ? 'value' : 'Value')]);
  }
  return objectOf(pairs);
}

defineBuiltin({ name: 'to_entries', arity: 0, fn: toEntries });
defineBuiltin({ name: 'from_entries', arity: 0, fn: fromEntries });
