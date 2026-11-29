// L37-loops: the builtins while(cond; update), until(cond; next) and repeat(f) (DESIGN.md "Leaves"), after
// jq-1.8.2's definitions (src/builtin.jq, MIT licence):
//
//   def while(cond; update): def _while: if cond then ., (update | _while) else empty end; _while;
//   def until(cond; next): def _until: if cond then . else (next | _until) end; _until;
//   def repeat(f): def _repeat: f, _repeat; _repeat;
//
// Each output of the condition takes its own branch, and each output of the update or the next step loops on. In
// jq-1.8.2 repeat(f) gives f's outputs on the same input over and over, and never ends by itself: only an error of
// f, or a consumer that stops reading (a `break`, a limit), ends it.

import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { truthy } from '../core/value.js';

const run = (closure, value) => evaluate(closure.node, value, closure.env);

function* whileLoop(value, cond, update) {
  for (const test of run(cond, value)) {
    if (!truthy(test)) continue;
    yield value;
    for (const next of run(update, value)) yield* whileLoop(next, cond, update);
  }
}

function* untilLoop(value, cond, step) {
  for (const test of run(cond, value)) {
    if (truthy(test)) yield value;
    else for (const next of run(step, value)) yield* untilLoop(next, cond, step);
  }
}

function* repeatLoop(input, f) {
  for (;;) yield* run(f, input);
}

defineBuiltin({ name: 'while', arity: 2, gen: (input, [cond, update]) => whileLoop(input, cond, update) });
defineBuiltin({ name: 'until', arity: 2, gen: (input, [cond, step]) => untilLoop(input, cond, step) });
defineBuiltin({ name: 'repeat', arity: 1, gen: (input, [f]) => repeatLoop(input, f) });
