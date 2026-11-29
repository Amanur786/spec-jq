// L48-convert: the builtins tostring, tojson, tonumber and toboolean (jq-1.8.2 src/builtin.c). tojson is a value's
// JSON text (core/dump.js), tostring the same but a string as it is. tonumber reads a string whole as decNumber's
// decNumberFromString does (no whitespace; a sign, then digits with an optional point and exponent, or Inf/Infinity,
// or NaN/sNaN with optional zero payload digits, case-insensitively), then makes the double jq makes of it: rounded
// half-even to 17 significant digits, then correctly rounded. toboolean reads exactly "true" or "false".

import { dump } from '../core/dump.js';
import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';

// The significant digits jq keeps of a decimal before it makes the double.
const KEPT_DIGITS = 17;
// Past this power of ten every double is 0 or infinite; the clamp keeps a huge exponent finite in the text built.
const POWER_LIMIT = 100000;
const DECIMAL = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;
const INFINITE = /^([+-]?)inf(?:inity)?$/i;
const NOT_A_NUMBER = /^[+-]?s?nan0*$/i;

// `significant` (no leading zero) cut to KEPT_DIGITS, rounded half to even: [digits, how many were cut].
function keep(significant) {
  const head = significant.slice(0, KEPT_DIGITS);
  const tail = significant.slice(KEPT_DIGITS);
  const half = '5'.padEnd(tail.length, '0');
  const odd = Number(head[head.length - 1]) % 2 === 1;
  const up = tail > half || (tail === half && tail !== '' && odd);
  return [up ? (BigInt(head) + 1n).toString() : head, tail.length];
}

// The double of a DECIMAL match, or undefined when it holds no digit.
function decimalDouble(match) {
  const [, sign, whole, fraction = '', exponent = '0'] = match;
  const digits = whole + fraction;
  if (digits === '') return undefined;
  const lead = digits.search(/[1-9]/);
  if (lead < 0) return sign === '-' ? -0 : 0;
  const [kept, cut] = keep(digits.slice(lead));
  const power = Math.min(POWER_LIMIT, Math.max(-POWER_LIMIT, Number(exponent) - fraction.length)) + cut;
  return Number(`${sign}${kept}e${power}`);
}

/** The double jq's tonumber reads from `text`, or undefined when it reads none. */
function parseNumber(text) {
  const decimal = DECIMAL.exec(text);
  if (decimal !== null) return decimalDouble(decimal);
  const infinite = INFINITE.exec(text);
  if (infinite !== null) return infinite[1] === '-' ? -Infinity : Infinity;
  return NOT_A_NUMBER.test(text) ? NaN : undefined;
}

function tonumber(input) {
  if (typeof input === 'number') return input;
  const number = typeof input === 'string' ? parseNumber(input) : undefined;
  if (number === undefined) throw typeError(input, 'cannot be parsed as a number');
  return number;
}

const BOOLEANS = { true: true, false: false };

function toboolean(input) {
  if (typeof input === 'boolean') return input;
  if (typeof input === 'string' && Object.hasOwn(BOOLEANS, input)) return BOOLEANS[input];
  throw typeError(input, 'cannot be parsed as a boolean');
}

defineBuiltin({ name: 'tostring', arity: 0, fn: (input) => (typeof input === 'string' ? input : dump(input)) });
defineBuiltin({ name: 'tojson', arity: 0, fn: (input) => dump(input) });
defineBuiltin({ name: 'tonumber', arity: 0, fn: tonumber });
defineBuiltin({ name: 'toboolean', arity: 0, fn: toboolean });
