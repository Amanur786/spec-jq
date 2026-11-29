// L71-capture-scan: `capture/1`, `capture/2`, `scan/1` and `scan/2` (DESIGN.md "Leaves"), built on L70-regex's
// `matches()`.

import { JqError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { typeError2 } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { newObject, typeOf } from '../core/value.js';
import { matches } from './regex.js';

function captureObject(match) {
  const obj = newObject();
  for (const cap of match.captures) {
    if (cap.name !== null) obj[cap.name] = cap.string;
  }
  return obj;
}

function unpackSpec(spec) {
  if (typeof spec === 'string') return [spec, null];
  if (!Array.isArray(spec) || spec.length === 0) {
    throw new JqError(`${typeOf(spec)} not a string or array`);
  }
  return [spec[0], spec.length > 1 ? spec[1] : null];
}

function* captureOne(input, [valArg]) {
  for (const spec of evaluate(valArg.node, input, valArg.env)) {
    const [re, flags] = unpackSpec(spec);
    for (const m of matches(input, re, flags, false)) yield captureObject(m);
  }
}

function* captureTwo(input, [reArg, flagsArg]) {
  for (const flags of evaluate(flagsArg.node, input, flagsArg.env)) {
    for (const re of evaluate(reArg.node, input, reArg.env)) {
      for (const m of matches(input, re, flags, false)) yield captureObject(m);
    }
  }
}

function prependGlobal(flags) {
  if (flags === null) return 'g';
  if (typeof flags === 'string') return `g${flags}`;
  throw typeError2('g', flags, 'cannot be added');
}

function* emitScan(input, re, flags) {
  const fullFlags = prependGlobal(flags);
  for (const m of matches(input, re, fullFlags, false)) {
    yield m.captures.length > 0 ? m.captures.map((c) => c.string) : m.string;
  }
}

function* scanOne(input, [reArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    yield* emitScan(input, re, null);
  }
}

function* scanTwo(input, [reArg, flagsArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    for (const flags of evaluate(flagsArg.node, input, flagsArg.env)) {
      yield* emitScan(input, re, flags);
    }
  }
}

defineBuiltin({ name: 'capture', arity: 1, gen: captureOne });
defineBuiltin({ name: 'capture', arity: 2, gen: captureTwo });
defineBuiltin({ name: 'scan', arity: 1, gen: scanOne });
defineBuiltin({ name: 'scan', arity: 2, gen: scanTwo });
