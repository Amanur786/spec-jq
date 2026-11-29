// L76-strptime: the builtins strptime(fmt), fromdate and fromdateiso8601. Its row is in DESIGN.md "Leaves".

import { JqError } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';
import { applyJqFixups, finishFields } from './strptime/fields.js';
import { parseFormat } from './strptime/parse.js';
import { isSpace, newState } from './strptime/state.js';

// The string as C reads it: up to its first NUL.
const truncateAtNul = (text) => text.split('\0', 1)[0];

// tm2jv: the fields in jq's order, the year counted from 1900 as C's tm_year is. A new state's tm holds them in that
// order, and a tm made from a gmtime array does too.
function timeArray(tm) {
  const [tmYear, ...rest] = Object.values(tm);
  return [tmYear + 1900, ...rest];
}

function strptimeValue(input, fmt) {
  if (typeof input !== 'string' || typeof fmt !== 'string') {
    throw new JqError('strptime/1 requires string inputs and arguments');
  }
  const text = truncateAtNul(input);
  const format = truncateAtNul(fmt);
  const state = newState(text);
  if (!parseFormat(state, format) || (state.pos < text.length && !isSpace(text[state.pos]))) {
    throw new JqError(`date "${text}" does not match format "${format}"`);
  }
  const tm = finishFields(state);
  applyJqFixups(tm);
  const result = timeArray(tm);
  if (state.pos < text.length) result.push(text.slice(state.pos));
  return result;
}

defineBuiltin({ name: 'strptime', arity: 1, fn: (input, fmt) => strptimeValue(input, fmt) });
defineBuiltin({ name: 'fromdateiso8601', arity: 0, params: [], body: 'strptime("%Y-%m-%dT%H:%M:%SZ")|mktime' });
defineBuiltin({ name: 'fromdate', arity: 0, params: [], body: 'fromdateiso8601' });
