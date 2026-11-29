// L72-split-regex: split(re; flags), splits(re), and splits(re; flags).

import { Env } from '../core/env.js';
import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { add } from '../eval/additive.js';

function invokeMatch(input, re, flags) {
  return evaluate(
    { kind: 'Call', name: 'match', args: [{ kind: 'Literal', value: re }, { kind: 'Literal', value: flags }] },
    input,
    Env.empty(),
  );
}

function* splitPieces(input, re, fl) {
  const globalFlags = add(fl, 'g');
  const found = [...invokeMatch(input, re, globalFlags)];
  const chars = Array.from(input);
  let cursor = 0;
  for (const m of found) {
    yield chars.slice(cursor, m.offset).join('');
    cursor = m.offset + m.length;
  }
  yield chars.slice(cursor).join('');
}

function* splitsOne(input, [reArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    yield* splitPieces(input, re, null);
  }
}

function* splitsTwo(input, [reArg, flArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    for (const fl of evaluate(flArg.node, input, flArg.env)) {
      yield* splitPieces(input, re, fl);
    }
  }
}

function* splitTwo(input, [reArg, flArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    for (const fl of evaluate(flArg.node, input, flArg.env)) {
      yield [...splitPieces(input, re, fl)];
    }
  }
}

defineBuiltin({ name: 'split', arity: 2, gen: splitTwo });
defineBuiltin({ name: 'splits', arity: 1, gen: splitsOne });
defineBuiltin({ name: 'splits', arity: 2, gen: splitsTwo });
