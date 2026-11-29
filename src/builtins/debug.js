// L80-debug: the builtins debug, debug(msgs) and stderr (DESIGN.md "Leaves"). jq's debug and stderr write the
// input to the error stream and pass it on; jq() writes nothing anywhere, so each passes its input on unchanged.
// debug(msgs) runs msgs on the input first: its outputs go nowhere, an error it raises is the program's, and the
// input is passed on once however many outputs msgs made, none included.

import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';

function* debugMsgs(input, args) {
  const msgs = args[0];
  for (const _output of evaluate(msgs.node, input, msgs.env)) {
    void _output; // msgs runs for its errors alone; its outputs are written nowhere.
  }
  yield input;
}

defineBuiltin({ name: 'debug', arity: 0, fn: (input) => input });
defineBuiltin({ name: 'debug', arity: 1, gen: debugMsgs });
defineBuiltin({ name: 'stderr', arity: 0, fn: (input) => input });
