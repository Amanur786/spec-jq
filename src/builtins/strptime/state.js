// The parse state of strptime, and the character reading glibc's strptime does in the C locale. A missing character
// reads as '' so that no test of it passes.

const SPACES = ' \t\n\v\f\r';
const FLAGS = '-_0^#';

export function newState(text) {
  return {
    text,
    pos: 0,
    tm: { tmYear: 0, mon: 0, mday: 0, hour: 0, min: 0, sec: 0, wday: 8, yday: 367 },
    century: -1,
    weekNo: 0,
    haveI: false,
    isPm: false,
    haveWday: false,
    haveYday: false,
    haveMon: false,
    haveMday: false,
    haveUweek: false,
    haveWweek: false,
    wantCentury: false,
    wantXday: false,
  };
}

export function peek(st, offset = 0) {
  return st.text[st.pos + offset] ?? '';
}

export function isSpace(ch) {
  return ch !== '' && SPACES.includes(ch);
}

export function isDigit(ch) {
  return ch >= '0' && ch <= '9';
}

export function isFlag(ch) {
  return ch !== '' && FLAGS.includes(ch);
}

export function skipSpaces(st) {
  while (isSpace(peek(st))) st.pos++;
}

// A number of at most maxDigits digits within from..to, after any spaces. Null when there is none.
export function readNumber(st, from, to, maxDigits) {
  skipSpaces(st);
  if (!isDigit(peek(st))) return null;
  let value = 0;
  let remaining = maxDigits;
  do {
    value = value * 10 + Number(peek(st));
    st.pos++;
    remaining--;
  } while (remaining > 0 && value * 10 <= to && isDigit(peek(st)));
  return value < from || value > to ? null : value;
}

// The length of the name at the position when the text there matches it ignoring ASCII case, else 0.
export function nameLength(st, name) {
  const candidate = st.text.slice(st.pos, st.pos + name.length);
  return candidate.length === name.length && candidate.toLowerCase() === name.toLowerCase() ? name.length : 0;
}

export function matchName(st, name) {
  const length = nameLength(st, name);
  st.pos += length;
  return length > 0;
}

export function matchChar(st, ch) {
  if (peek(st) !== ch) return false;
  st.pos++;
  return true;
}
