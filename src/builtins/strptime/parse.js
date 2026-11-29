// The walk of a strptime format over the input: whitespace in the format matches any run of spaces in the input, other
// characters match themselves, and each % conversion is one of the matchers, a composite format or a modified letter.

import { COMPOSITE, MATCHERS, MODIFIED, NAMED } from './conversions.js';
import { isDigit, isFlag, isSpace, matchChar, skipSpaces } from './state.js';

const MATCHER_TABLE = new Map([...MATCHERS, ...NAMED]);

function conversionKey(fmt, index) {
  const letter = fmt[index] ?? '';
  if (letter !== 'E' && letter !== 'O') return { key: letter, next: index + 1 };
  return { key: MODIFIED.get(letter + (fmt[index + 1] ?? '')) ?? '', next: index + 2 };
}

function runConversion(st, key) {
  if (COMPOSITE.has(key)) {
    const [format, setsXday] = COMPOSITE.get(key);
    if (!parseFormat(st, format)) return false;
    if (setsXday) st.wantXday = true;
    return true;
  }
  const matcher = MATCHER_TABLE.get(key);
  return matcher !== undefined && matcher(st);
}

// The index after the conversion at start (just past the %), or null when it does not match.
function parseConversion(st, fmt, start) {
  let index = start;
  while (index < fmt.length && isFlag(fmt[index])) index++;
  while (index < fmt.length && isDigit(fmt[index])) index++;
  const { key, next } = conversionKey(fmt, index);
  return runConversion(st, key) ? next : null;
}

// Walks fmt over the state's input from its position: true when every part of fmt matched.
export function parseFormat(st, fmt) {
  let index = 0;
  while (index < fmt.length) {
    if (isSpace(fmt[index])) {
      skipSpaces(st);
      index++;
    } else if (fmt[index] !== '%') {
      if (!matchChar(st, fmt[index])) return false;
      index++;
    } else {
      const next = parseConversion(st, fmt, index + 1);
      if (next === null) return false;
      index = next;
    }
  }
  return true;
}
