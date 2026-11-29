// L39-with-entries (claim group G02-entries): the builtin with_entries(f) (DESIGN.md "Leaves"), after jq-1.8.2's
// `def with_entries(f): to_entries | map(f) | from_entries;` (src/builtin.jq, MIT licence): every output of f on
// each entry is an entry of the result.

import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { fromEntries, toEntries } from './entries.js';

function* withEntries(input, [f]) {
  const mapped = [];
  for (const entry of toEntries(input)) mapped.push(...evaluate(f.node, entry, f.env));
  yield fromEntries(mapped);
}

defineBuiltin({ name: 'with_entries', arity: 1, gen: withEntries });
