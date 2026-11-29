import { JqError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { add } from '../eval/additive.js';
import { compare } from '../eval/compare.js';

function numericCheck(a, b) {
  if (typeof a !== 'number' || typeof b !== 'number') {
    throw new JqError('Range bounds must be numeric');
  }
}

function lt(a, b) {
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  return compare(a, b) < 0;
}

function gt(a, b) {
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  return compare(a, b) > 0;
}

function* range1(input, args) {
  const uptoArg = args[0];
  for (const upto of evaluate(uptoArg.node, input, uptoArg.env)) {
    numericCheck(0, upto);
    for (let cur = 0; !(cur >= upto); cur += 1) yield cur;
  }
}

function* range2(input, args) {
  const [fromArg, uptoArg] = args;
  for (const from of evaluate(fromArg.node, input, fromArg.env)) {
    for (const upto of evaluate(uptoArg.node, input, uptoArg.env)) {
      numericCheck(from, upto);
      for (let cur = from; !(cur >= upto); cur += 1) yield cur;
    }
  }
}

function* range3(input, args) {
  const [initArg, uptoArg, byArg] = args;
  for (const init of evaluate(initArg.node, input, initArg.env)) {
    for (const upto of evaluate(uptoArg.node, input, uptoArg.env)) {
      for (const by of evaluate(byArg.node, input, byArg.env)) {
        const up = gt(by, 0);
        const down = lt(by, 0);
        if (!up && !down) continue;
        let cur = init;
        while (up ? lt(cur, upto) : gt(cur, upto)) {
          yield cur;
          cur = add(cur, by);
        }
      }
    }
  }
}

defineBuiltin({ name: 'range', arity: 1, gen: range1 });
defineBuiltin({ name: 'range', arity: 2, gen: range2 });
defineBuiltin({ name: 'range', arity: 3, gen: range3 });
