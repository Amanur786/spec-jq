// L70-regex: test/1, test/2, match/1, match/2, and exported matches(input, regex, flags, testOnly).

import { JqError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { newObject, typeOf } from '../core/value.js';
import { buildRegExp, splitTopAlternatives, translatePattern } from './regex/compile.js';

function parseFlags(flags) {
  if (flags === null) {
    return { global: false, ignoreCase: false, dotAll: false, ignoreEmpty: false, extended: false, longest: false };
  }
  if (typeof flags !== 'string') throw typeError(flags, 'is not a string');
  const opts = { global: false, ignoreCase: false, dotAll: false, ignoreEmpty: false, extended: false, longest: false };
  for (let i = 0; i < flags.length; i += 1) {
    const ch = flags[i];
    if (ch === 'g') opts.global = true;
    else if (ch === 'i') opts.ignoreCase = true;
    else if (ch === 'm') opts.dotAll = true;
    else if (ch === 'p') opts.dotAll = true;
    else if (ch === 'n') opts.ignoreEmpty = true;
    else if (ch === 'x') opts.extended = true;
    else if (ch === 'l') opts.longest = true;
    else if (ch !== 's') throw new JqError(`${flags} is not a valid modifier string`);
  }
  return opts;
}

function buildOffsetMap(str) {
  const map = new Int32Array(str.length + 1);
  let cp = 0;
  let i = 0;
  while (i < str.length) {
    map[i] = cp;
    if (str.codePointAt(i) > 0xffff) {
      map[i + 1] = cp;
      i += 2;
    } else {
      i += 1;
    }
    cp += 1;
  }
  map[str.length] = cp;
  return map;
}

function buildMatchObject(m, offsetMap, groupNames, groupOffset) {
  const [startU, endU] = m.indices[0];
  const offset = offsetMap[startU];
  const length = offsetMap[endU] - offset;
  const captures = [];
  for (let i = 0; i < groupNames.length; i += 1) {
    const cap = newObject();
    const localIdx = i - groupOffset + 1;
    const span = localIdx >= 1 && localIdx < m.indices.length ? m.indices[localIdx] : undefined;
    if (span === undefined) {
      cap.offset = -1;
      cap.string = null;
      cap.length = 0;
      cap.name = groupNames[i];
    } else {
      const cOff = offsetMap[span[0]];
      cap.offset = cOff;
      cap.length = offsetMap[span[1]] - cOff;
      cap.string = m[localIdx];
      cap.name = groupNames[i];
    }
    captures.push(cap);
  }
  const obj = newObject();
  obj.offset = offset;
  obj.length = length;
  obj.string = m[0];
  obj.captures = captures;
  return obj;
}

function stepChar(str, pos) {
  if (pos >= str.length) return pos + 1;
  return pos + (str.codePointAt(pos) > 0xffff ? 2 : 1);
}

function countCaptures(src) {
  let count = 0;
  let inClass = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (ch === '\\') i += 1;
    else if (inClass) { if (ch === ']') inClass = false; }
    else if (ch === '[') inClass = true;
    else if (ch === '(' && src[i + 1] !== '?') count += 1;
  }
  return count;
}

function findGlobalLongest(alts, input, fromPos, ignoreEmpty) {
  let best = null;
  let bestLen = -1;
  let bestGroupOffset = 0;
  let pos = fromPos;
  while (pos <= input.length) {
    for (const alt of alts) {
      alt.re.lastIndex = pos;
      const m = alt.re.exec(input);
      if (m === null) continue;
      const len = m.indices[0][1] - m.indices[0][0];
      if (ignoreEmpty && len === 0) continue;
      if (len > bestLen) {
        best = m;
        bestLen = len;
        bestGroupOffset = alt.groupOffset;
      }
    }
    pos = stepChar(input, pos);
  }
  return best === null ? null : { match: best, groupOffset: bestGroupOffset };
}

function execLongest(source, jsBase, input, opts, offsetMap, groupNames, testOnly) {
  const parts = splitTopAlternatives(source);
  const alts = [];
  let gOff = 0;
  for (const part of parts) {
    alts.push({ re: buildRegExp(part, `${jsBase}y`), groupOffset: gOff });
    gOff += countCaptures(part);
  }
  const out = [];
  let pos = 0;
  while (pos <= input.length) {
    const found = findGlobalLongest(alts, input, pos, opts.ignoreEmpty);
    if (found === null) break;
    const { match: m, groupOffset } = found;
    const [startU, endU] = m.indices[0];
    if (testOnly) return true;
    out.push(buildMatchObject(m, offsetMap, groupNames, groupOffset));
    if (!opts.global) return out;
    pos = endU === startU ? stepChar(input, endU) : endU;
  }
  return testOnly ? false : out;
}

function execStandard(re, input, opts, offsetMap, groupNames, testOnly) {
  const out = [];
  let pos = 0;
  while (pos <= input.length) {
    re.lastIndex = pos;
    const m = re.exec(input);
    if (m === null) break;
    const [startU, endU] = m.indices[0];
    if (endU > startU || !opts.ignoreEmpty) {
      if (testOnly) return true;
      out.push(buildMatchObject(m, offsetMap, groupNames, 0));
      if (!opts.global) return out;
    }
    pos = endU === startU ? stepChar(input, endU) : endU;
  }
  return testOnly ? false : out;
}

/** matches(input, regex, flags, testOnly): jq's `_match_impl`. */
export function matches(input, regex, flags, testOnly) {
  if (typeof input !== 'string') throw typeError(input, 'cannot be matched, as it is not a string');
  if (typeof regex !== 'string') throw typeError(regex, 'is not a string');
  const opts = parseFlags(flags);
  const { source, groupNames } = translatePattern(regex, opts.extended);
  const jsBase = `du${opts.ignoreCase ? 'i' : ''}${opts.dotAll ? 's' : ''}`;
  const offsetMap = testOnly ? null : buildOffsetMap(input);
  if (opts.longest) return execLongest(source, jsBase, input, opts, offsetMap, groupNames, testOnly);
  const re = buildRegExp(source, `${jsBase}g`);
  return execStandard(re, input, opts, offsetMap, groupNames, testOnly);
}

function unpackArg(val) {
  if (typeof val === 'string') return [val, null];
  if (Array.isArray(val) && val.length > 0) return [val[0], val.length > 1 ? val[1] : null];
  throw new JqError(`${typeOf(val)} not a string or array`);
}

function* matchOneGen(input, [valArg]) {
  for (const val of evaluate(valArg.node, input, valArg.env)) {
    const [re, fl] = unpackArg(val);
    yield* matches(input, re, fl, false);
  }
}

function* matchTwoGen(input, [reArg, flArg]) {
  for (const fl of evaluate(flArg.node, input, flArg.env)) {
    for (const re of evaluate(reArg.node, input, reArg.env)) {
      yield* matches(input, re, fl, false);
    }
  }
}

defineBuiltin({
  name: 'test',
  arity: 1,
  fn: (input, val) => {
    const [re, fl] = unpackArg(val);
    return matches(input, re, fl, true);
  },
});
defineBuiltin({ name: 'test', arity: 2, fn: (input, re, fl) => matches(input, re, fl, true) });
defineBuiltin({ name: 'match', arity: 1, gen: matchOneGen });
defineBuiltin({ name: 'match', arity: 2, gen: matchTwoGen });
