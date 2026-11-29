// L47-index-rindex (claim group G05-indices): the builtins index($i) and rindex($i), which jq-1.8.2 defines through
// indices
//
//   def index($i):  indices($i) | .[0];
//   def rindex($i): indices($i) | .[-1:][0];
//
// so a start, or a start at the end, and null where there is none — `[] | .[0]` is null — and whatever `indices` gave
// for an input that is neither an array nor a string indexed the same way, its own refusals included.

import { defineBuiltin } from '../core/registry.js';
import { indexValue, sliceValue } from '../eval/access.js';
import { indicesOf } from './indices.js';

defineBuiltin({ name: 'index', arity: 1, fn: (input, key) => indexValue(indicesOf(input, key), 0) });
defineBuiltin({
  name: 'rindex',
  arity: 1,
  fn: (input, key) => indexValue(sliceValue(indicesOf(input, key), -1, null), 0),
});
