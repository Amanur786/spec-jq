// L73-sub-gsub: `sub/2`, `sub/3`, `gsub/2` and `gsub/3` (DESIGN.md "Leaves"), binding named captures as `.`
// inside the replacement filter and zipping replacement streams across matches exactly as jq-1.8.2 does.

import { evaluate } from '../core/eval.js';
import { typeError2 } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { newObject } from '../core/value.js';
import { matches } from './regex.js';

function appendG(flags) {
  if (flags === null) return 'g';
  if (typeof flags === 'string') return `${flags}g`;
  throw typeError2(flags, 'g', 'cannot be added');
}

function concatPiece(prefix, value) {
  if (value === null) return prefix;
  if (typeof value === 'string') return prefix + value;
  throw typeError2(prefix, value, 'cannot be added');
}

function namedMap(match) {
  const out = newObject();
  for (const cap of match.captures) {
    if (cap.name !== null) out[cap.name] = cap.string;
  }
  return out;
}

function* runSub(input, re, tostrArg, flags) {
  const edits = matches(input, re, flags, false);
  const chars = Array.from(input);
  const acc = [];
  let prev = 0;
  for (const edit of edits) {
    const gap = chars.slice(prev, edit.offset).join('');
    const ctx = namedMap(edit);
    let idx = 0;
    for (const rep of evaluate(tostrArg.node, ctx, tostrArg.env)) {
      const base = idx < acc.length ? acc[idx] : '';
      acc[idx] = concatPiece(base + gap, rep);
      idx += 1;
    }
    prev = edit.offset + edit.length;
  }
  if (acc.length === 0) {
    yield input;
    return;
  }
  const tail = chars.slice(prev).join('');
  for (const item of acc) yield item + tail;
}

function* subTwo(input, [reArg, tostrArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    yield* runSub(input, re, tostrArg, '');
  }
}

function* subThree(input, [reArg, tostrArg, flagsArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    for (const flags of evaluate(flagsArg.node, input, flagsArg.env)) {
      yield* runSub(input, re, tostrArg, flags);
    }
  }
}

function* gsubTwo(input, [reArg, tostrArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    yield* runSub(input, re, tostrArg, 'g');
  }
}

function* gsubThree(input, [reArg, tostrArg, flagsArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    for (const flags of evaluate(flagsArg.node, input, flagsArg.env)) {
      yield* runSub(input, re, tostrArg, appendG(flags));
    }
  }
}

defineBuiltin({ name: 'sub', arity: 2, gen: subTwo });
defineBuiltin({ name: 'sub', arity: 3, gen: subThree });
defineBuiltin({ name: 'gsub', arity: 2, gen: gsubTwo });
defineBuiltin({ name: 'gsub', arity: 3, gen: gsubThree });
