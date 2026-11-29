// The conversions of strptime in glibc's C locale: the numbers they read, the names they match and the zone, epoch and
// meridiem forms. Each matcher moves the state past what it reads and returns whether it matched. The composite
// conversions (%c, %T and the rest) are formats, handled by the walker in parse.js.

import { JqError } from '../../core/errors.js';
import { builtinOf } from '../../core/registry.js';
import { isDigit, isSpace, matchChar, matchName, nameLength, peek, readNumber, skipSpaces } from './state.js';

const WEEKDAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
const MONTHS = 'January February March April May June July August September October November December'.split(' ');

// The formats of the composite conversions, and whether each sets want_xday.
export const COMPOSITE = new Map([
  ['c', ['%a %b %e %H:%M:%S %Y', true]],
  ['D', ['%m/%d/%y', true]],
  ['F', ['%Y-%m-%d', true]],
  ['x', ['%m/%d/%y', true]],
  ['r', ['%I:%M:%S %p', false]],
  ['R', ['%H:%M', false]],
  ['T', ['%H:%M:%S', false]],
  ['X', ['%H:%M:%S', false]],
]);

// Modified conversions, E or O then a letter, to the conversion each one reads as in the C locale.
export const MODIFIED = new Map([
  ['Ec', 'c'], ['EC', 'C'], ['Ex', 'x'], ['EX', 'X'], ['Ey', 'y'], ['EY', 'Y'],
  ['Od', 'd'], ['Oe', 'e'], ['OH', 'H'], ['OI', 'I'], ['Om', 'm'], ['OM', 'M'], ['OS', 'S'],
  ['OU', 'U'], ['OW', 'W'], ['OV', 'V'], ['Ow', 'w'], ['Oy', 'Oy'], ['Ob', 'b'], ['OB', 'B'], ['Oh', 'h'],
]);

const yearInCentury = (value) => (value >= 69 ? value : value + 100);
const setTm = (st, fields) => Object.assign(st.tm, fields);

function numberMatcher(from, to, digits, apply) {
  return (st) => {
    const value = readNumber(st, from, to, digits);
    if (value === null) return false;
    apply(st, value);
    return true;
  };
}

function longestName(st, names, abbreviations) {
  let best = -1;
  let bestLength = 0;
  names.forEach((name, index) => {
    for (const candidate of [name, abbreviations[index]]) {
      const length = nameLength(st, candidate);
      if (length > bestLength) {
        best = index;
        bestLength = length;
      }
    }
  });
  st.pos += bestLength;
  return best;
}

function nameMatcher(names, apply) {
  const abbreviations = names.map((name) => name.slice(0, 3));
  return (st) => {
    const index = longestName(st, names, abbreviations);
    if (index < 0) return false;
    apply(st, index);
    return true;
  };
}

// A zone: Z, or a sign then two or four digits, with an optional colon after the hours.
function zoneMatcher(st) {
  skipSpaces(st);
  if (peek(st) === 'Z') {
    st.pos++;
    return true;
  }
  if (peek(st) !== '+' && peek(st) !== '-') return false;
  st.pos++;
  let count = 0;
  let value = 0;
  while (count < 4 && isDigit(peek(st))) {
    value = value * 10 + Number(peek(st));
    st.pos++;
    count++;
    if (peek(st) === ':' && count === 2 && isDigit(peek(st, 1))) st.pos++;
  }
  if (count === 2) return true;
  return count === 4 && value % 100 < 60;
}

// gmtime's fields of the seconds, or null where C's localtime_r would fail.
function localFields(seconds) {
  try {
    return builtinOf('gmtime', 0).fn(seconds);
  } catch (error) {
    if (error instanceof JqError) return null;
    throw error;
  }
}

// Seconds since the epoch, read as the local time of UTC.
function epochMatcher(st) {
  if (!isDigit(peek(st))) return false;
  let digits = '';
  while (isDigit(peek(st))) digits += st.text[st.pos++];
  const fields = localFields(Number(digits));
  if (fields === null) return false;
  const [year, mon, mday, hour, min, sec, wday, yday] = fields;
  st.tm = { tmYear: year - 1900, mon, mday, hour, min, sec, wday, yday };
  return true;
}

function meridiemMatcher(st) {
  if (matchName(st, 'AM')) {
    st.isPm = false;
    return true;
  }
  if (!matchName(st, 'PM')) return false;
  st.isPm = true;
  return true;
}

// %G: a run of digits, not read as a year.
function isoYearMatcher(st) {
  if (!isDigit(peek(st))) return false;
  while (isDigit(peek(st))) st.pos++;
  return true;
}

// %Z: the spaces, then the non-space characters.
function zoneNameMatcher(st) {
  skipSpaces(st);
  while (peek(st) !== '' && !isSpace(peek(st))) st.pos++;
  return true;
}

const spacesMatcher = (st) => {
  skipSpaces(st);
  return true;
};

const percentMatcher = (st) => matchChar(st, '%');

const DAY_SET = (st, v) => {
  setTm(st, { mday: v });
  st.haveMday = true;
  st.wantXday = true;
};
const HOUR_SET = (st, v) => {
  setTm(st, { hour: v });
  st.haveI = false;
};
const HOUR12_SET = (st, v) => {
  setTm(st, { hour: v % 12 });
  st.haveI = true;
};
const WEEKDAY_SET = (st, index) => {
  setTm(st, { wday: index });
  st.haveWday = true;
};
const MONTH_SET = (st, index) => {
  setTm(st, { mon: index });
  st.haveMon = true;
  st.wantXday = true;
};

// The numeric conversions: digits within from..to, at most the given number of digits, and what they set.
export const MATCHERS = new Map([
  ['C', numberMatcher(0, 99, 2, (st, v) => Object.assign(st, { century: v, wantXday: true }))],
  ['d', numberMatcher(1, 31, 2, DAY_SET)],
  ['e', numberMatcher(1, 31, 2, DAY_SET)],
  ['H', numberMatcher(0, 23, 2, HOUR_SET)],
  ['k', numberMatcher(0, 23, 2, HOUR_SET)],
  ['I', numberMatcher(1, 12, 2, HOUR12_SET)],
  ['l', numberMatcher(1, 12, 2, HOUR12_SET)],
  ['j', numberMatcher(1, 366, 3, (st, v) => Object.assign(st, { haveYday: true }, setTm(st, { yday: v - 1 })))],
  ['m', numberMatcher(1, 12, 2, (st, v) => MONTH_SET(st, v - 1))],
  ['M', numberMatcher(0, 59, 2, (st, v) => setTm(st, { min: v }))],
  ['S', numberMatcher(0, 61, 2, (st, v) => setTm(st, { sec: v }))],
  ['u', numberMatcher(1, 7, 1, (st, v) => WEEKDAY_SET(st, v % 7))],
  ['w', numberMatcher(0, 6, 1, (st, v) => WEEKDAY_SET(st, v))],
  ['g', numberMatcher(0, 99, 2, () => undefined)],
  ['V', numberMatcher(0, 53, 2, () => undefined)],
  ['U', numberMatcher(0, 53, 2, (st, v) => Object.assign(st, { weekNo: v, haveUweek: true }))],
  ['W', numberMatcher(0, 53, 2, (st, v) => Object.assign(st, { weekNo: v, haveWweek: true }))],
  ['y', numberMatcher(0, 99, 2, (st, v) => {
    setTm(st, { tmYear: yearInCentury(v) });
    st.wantCentury = true;
    st.wantXday = true;
  })],
  ['Oy', numberMatcher(0, 99, 2, (st, v) => {
    setTm(st, { tmYear: yearInCentury(v) });
    st.wantXday = true;
  })],
  ['Y', numberMatcher(0, 9999, 4, (st, v) => {
    setTm(st, { tmYear: v - 1900 });
    st.wantCentury = false;
    st.wantXday = true;
  })],
]);

const WEEKDAY_ABBREVIATIONS_SET = nameMatcher(WEEKDAYS, WEEKDAY_SET);
const MONTH_NAME_SET = nameMatcher(MONTHS, MONTH_SET);

export const NAMED = new Map([
  ['%', percentMatcher],
  ['n', spacesMatcher],
  ['t', spacesMatcher],
  ['a', WEEKDAY_ABBREVIATIONS_SET],
  ['A', WEEKDAY_ABBREVIATIONS_SET],
  ['b', MONTH_NAME_SET],
  ['B', MONTH_NAME_SET],
  ['h', MONTH_NAME_SET],
  ['p', meridiemMatcher],
  ['G', isoYearMatcher],
  ['Z', zoneNameMatcher],
  ['z', zoneMatcher],
  ['s', epochMatcher],
]);
