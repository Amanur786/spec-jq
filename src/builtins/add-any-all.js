// L33-add-any-all: the builtins add, add(f), any, any(c), any(g; c), all, all(c) and all(g; c) (DESIGN.md
// "Leaves"). They take filters, so they are `gen` builtins: the call leaf hands each argument as a closure
// {node, env} to evaluate where needed. add folds with L09's `+` from null over `.[]` (arity 0) or over every
// output of f on the input (arity 1), so a non-iterable input raises L07's iterate error and a bad pair raises
// L09's. any and all scan a generator's outputs (`.[]` for arities 0/1, g for arity 2) through a condition
// (`.` for arity 0, c otherwise), lazily: the first decisive verdict (truthy for any, falsey for all) is the
// answer and nothing further is pulled, from the condition or the generator; a condition that yields nothing
// for an element moves on to the next, and an exhausted generator gives any false, all true. Errors propagate
// when reached.

import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { truthy } from '../core/value.js';
import { add as addValues } from '../eval/additive.js';
import { entriesOf } from '../eval/iterate.js';

function* add(input, args) {
  let acc = null;
  const values = args.length === 0
    ? entriesOf(input).map(([, value]) => value)
    : evaluate(args[0].node, input, args[0].env);
  for (const value of values) acc = addValues(acc, value);
  yield acc;
}

// The scan behind any and all: yields `found` at the first verdict `decisive` accepts, else `missing` once the
// generator is exhausted. Arity 2's generator is args[0] and its condition args[1]; arities 0/1 generate `.[]`
// over the input, and arity 0's condition is the element itself.
function* scan(input, args, decisive, found, missing) {
  const gen = args.length === 2 ? args[0] : null;
  const cond = args.length === 2 ? args[1] : (args[0] ?? null);
  const elements = gen === null
    ? entriesOf(input).map(([, value]) => value)
    : evaluate(gen.node, input, gen.env);
  for (const element of elements) {
    const verdicts = cond === null ? [element] : evaluate(cond.node, element, cond.env);
    for (const verdict of verdicts) {
      if (decisive(verdict)) {
        yield found;
        return;
      }
    }
  }
  yield missing;
}

function* any(input, args) {
  yield* scan(input, args, truthy, true, false);
}

function* all(input, args) {
  yield* scan(input, args, (value) => !truthy(value), false, true);
}

defineBuiltin({ name: 'add', arity: 0, gen: add });
defineBuiltin({ name: 'add', arity: 1, gen: add });
defineBuiltin({ name: 'any', arity: 0, gen: any });
defineBuiltin({ name: 'any', arity: 1, gen: any });
defineBuiltin({ name: 'any', arity: 2, gen: any });
defineBuiltin({ name: 'all', arity: 0, gen: all });
defineBuiltin({ name: 'all', arity: 1, gen: all });
defineBuiltin({ name: 'all', arity: 2, gen: all });
