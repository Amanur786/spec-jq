// L49-fromjson: the byte-level pieces of jq-1.8.2's JSON parser (src/jv_parse.c, src/jv.c). jq parses the UTF-8 bytes
// of a string, so a column counts bytes and a `\uXXXX` escape needs four bytes, not four characters, after its `u`.
//
//   utf8Bytes      a string's UTF-8 bytes
//   decodeString   found_string: a string token's bytes (between its quotes) to its text, or the message it raises.
//                  A lone low surrogate escape becomes U+FFFD, as jv_string_sized replaces the bad UTF-8 it encodes to
//   tokenText      a literal token's bytes as text, cut at its first NUL as the C string jq hands decNumber is
//   readNumber     jv_number_with_literal on a token: decNumberFromString's syntax, NaN (no payload) and the
//                  infinities included, then jvp_literal_number_to_double: 17 digits, half to even, then the nearest
//                  double. undefined for a token that is no number

const BACKSLASH = 0x5c;
const REPLACEMENT = 0xfffd;
const CHUNK = 4096;

const CONTROL = 'Invalid string: control characters from U+0000 through U+001F must be escaped';
const BAD_PAIR = 'Invalid \\uXXXX\\uXXXX surrogate pair escape';

const SIMPLE_ESCAPES = new Map([
  [0x5c, 0x5c],
  [0x22, 0x22],
  [0x2f, 0x2f],
  [0x62, 0x08],
  [0x66, 0x0c],
  [0x74, 0x09],
  [0x6e, 0x0a],
  [0x72, 0x0d],
]);

/** The UTF-8 bytes of `text`, one number each. */
export function utf8Bytes(text) {
  const out = [];
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return out;
}

function fromUnits(units, build) {
  let out = '';
  for (let i = 0; i < units.length; i += CHUNK) out += build(...units.slice(i, i + CHUNK));
  return out;
}

// The value of the hex digit `b`, or -1.
function hexDigit(b) {
  if (b >= 0x30 && b <= 0x39) return b - 0x30;
  if (b >= 0x61 && b <= 0x66) return b - 0x61 + 10;
  if (b >= 0x41 && b <= 0x46) return b - 0x41 + 10;
  return -1;
}

// unhex4: the four hex digits at bytes[at], or -1.
function unhex4(bytes, at) {
  let r = 0;
  for (let i = at; i < at + 4; i += 1) {
    const n = hexDigit(bytes[i]);
    if (n < 0) return -1;
    r = (r << 4) | n;
  }
  return r;
}

// The `\u` escape whose four digits start at bytes[at]: {codePoint, next} or the message it raises.
function unicodeEscape(bytes, at) {
  if (at + 4 > bytes.length) return 'Invalid \\uXXXX escape';
  const high = unhex4(bytes, at);
  if (high < 0) return 'Invalid characters in \\uXXXX escape';
  let next = at + 4;
  let codePoint = high;
  if (high >= 0xd800 && high <= 0xdbff) {
    if (next + 6 > bytes.length || bytes[next] !== BACKSLASH || bytes[next + 1] !== 0x75) return BAD_PAIR;
    const low = unhex4(bytes, next + 2);
    if (!(low >= 0xdc00 && low <= 0xdfff)) return BAD_PAIR;
    next += 6;
    codePoint = 0x10000 + (((high - 0xd800) << 10) | (low - 0xdc00));
  }
  if (codePoint >= 0xdc00 && codePoint <= 0xdfff) codePoint = REPLACEMENT;
  return { codePoint, next };
}

// The code point of the (well-formed) UTF-8 sequence led by bytes[at], and its length.
function utf8Sequence(bytes, at) {
  const lead = bytes[at];
  let size = 4;
  let codePoint = lead & 0x07;
  if (lead < 0xe0) {
    size = 2;
    codePoint = lead & 0x1f;
  } else if (lead < 0xf0) {
    size = 3;
    codePoint = lead & 0x0f;
  }
  for (let i = 1; i < size; i += 1) codePoint = (codePoint << 6) | (bytes[at + i] & 0x3f);
  return { codePoint, size };
}

// One escape whose letter is at bytes[at]: {codePoint, next} or the message it raises.
function escapeAt(bytes, at) {
  if (at >= bytes.length) return 'Expected escape character at end of string';
  const letter = bytes[at];
  if (letter === 0x75) return unicodeEscape(bytes, at + 1);
  const codePoint = SIMPLE_ESCAPES.get(letter);
  return codePoint === undefined ? 'Invalid escape' : { codePoint, next: at + 1 };
}

/** found_string: {text} of a string token's bytes, or {error} with the message jq raises. */
export function decodeString(bytes) {
  const codePoints = [];
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];
    if (b === BACKSLASH) {
      const escape = escapeAt(bytes, i + 1);
      if (typeof escape === 'string') return { error: escape };
      codePoints.push(escape.codePoint);
      i = escape.next;
    } else if (b < 0x20) {
      return { error: CONTROL };
    } else if (b < 0x80) {
      codePoints.push(b);
      i += 1;
    } else {
      const { codePoint, size } = utf8Sequence(bytes, i);
      codePoints.push(codePoint);
      i += size;
    }
  }
  return { text: fromUnits(codePoints, String.fromCodePoint) };
}

/** A literal token's bytes as text, up to its first NUL; a byte over 0x7f stays one (non-ASCII) character. */
export function tokenText(bytes) {
  const nul = bytes.indexOf(0);
  return fromUnits(nul < 0 ? bytes : bytes.slice(0, nul), String.fromCharCode);
}

const FINITE = /^([+-]?)(?:(\d+)\.?(\d*)|\.(\d+))(?:[eE]([+-]?)(\d+))?$/;
const INFINITE = /^([+-]?)inf(?:inity)?$/i;
const NOT_A_NUMBER = /^[+-]?s?nan0*$/i;
const DOUBLE_DIGITS = 17;

// `digits` plus one in its last place, as a digit string (one longer when every digit is 9).
function increment(digits) {
  let i = digits.length - 1;
  while (i >= 0 && digits[i] === '9') i -= 1;
  if (i < 0) return `1${'0'.repeat(digits.length)}`;
  return `${digits.slice(0, i)}${Number(digits[i]) + 1}${'0'.repeat(digits.length - 1 - i)}`;
}

// The first 17 of `digits`, rounded half to even on the rest (decNumberReduce in jq's 17-digit context).
function roundDigits(digits) {
  const kept = digits.slice(0, DOUBLE_DIGITS);
  const first = digits[DOUBLE_DIGITS];
  const beyondHalf = /[1-9]/.test(digits.slice(DOUBLE_DIGITS + 1));
  const up = first > '5' || (first === '5' && (beyondHalf || Number(kept[DOUBLE_DIGITS - 1]) % 2 === 1));
  return up ? increment(kept) : kept;
}

// The double of the decimal match `m` of FINITE.
function finiteDouble(m) {
  const [, sign, whole = '', afterWhole, fractionOnly, exponentSign, exponentDigits = '0'] = m;
  const fraction = afterWhole ?? fractionOnly;
  const digits = `${whole}${fraction}`.replace(/^0+/, '');
  if (digits === '') return sign === '-' ? -0 : 0;
  const scale = Math.min(Number(exponentDigits), 2e9);
  let exponent = (exponentSign === '-' ? -scale : scale) - fraction.length;
  let kept = digits;
  if (digits.length > DOUBLE_DIGITS) {
    kept = roundDigits(digits);
    exponent += digits.length - DOUBLE_DIGITS;
  }
  return Number(`${sign}${kept}e${exponent}`);
}

/** jq's number of the literal token `text` (tokenText), as a double; undefined when it is no number. */
export function readNumber(text) {
  const finite = FINITE.exec(text);
  if (finite !== null) return finiteDouble(finite);
  const infinite = INFINITE.exec(text);
  if (infinite !== null) return infinite[1] === '-' ? -Infinity : Infinity;
  return NOT_A_NUMBER.test(text) ? NaN : undefined;
}
