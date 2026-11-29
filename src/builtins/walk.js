// L56-walk: walk(f), bottom-up over arrays and objects.

import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { isObject, newObject } from '../core/value.js';

function* walkValue(value, arg) {
  if (Array.isArray(value)) {
    const mapped = [];
    for (const elem of value) {
      for (const out of walkValue(elem, arg)) mapped.push(out);
    }
    yield* evaluate(arg.node, mapped, arg.env);
    return;
  }
  if (isObject(value)) {
    const obj = newObject();
    for (const key of Object.keys(value)) {
      const iter = walkValue(value[key], arg)[Symbol.iterator]();
      const step = iter.next();
      if (!step.done) obj[key] = step.value;
    }
    yield* evaluate(arg.node, obj, arg.env);
    return;
  }
  yield* evaluate(arg.node, value, arg.env);
}

defineBuiltin({
  name: 'walk',
  arity: 1,
  *gen(input, args) {
    yield* walkValue(input, args[0]);
  },
});
