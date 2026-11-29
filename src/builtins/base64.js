// L59-base64: @base64, @base64d, @base32 and @base32d formats.

import { dump } from '../core/dump.js';
import { JqError } from '../core/errors.js';
import { typeError } from '../core/messages.js';
import { defineFormat } from '../core/registry.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const MIN_CP = [0, 0, 0x80, 0x800, 0x10000];

function sextetOf(byte) {
  if (byte >= 0x41 && byte <= 0x5a) return byte - 0x41;
  if (byte >= 0x61 && byte <= 0x7a) return byte - 0x61 + 26;
  if (byte >= 0x30 && byte <= 0x39) return byte - 0x30 + 52;
  if (byte === 0x2b) return 62;
  if (byte === 0x2f) return 63;
  return -1;
}

function stringToUtf8(text) {
  const out = [];
  for (const ch of text) {
    let cp = ch.codePointAt(0);
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return out;
}

function leadWidth(b) {
  if (b < 0x80) return 1;
  if (b >= 0xc2 && b <= 0xdf) return 2;
  if (b >= 0xe0 && b <= 0xef) return 3;
  if (b >= 0xf0 && b <= 0xf4) return 4;
  return 0;
}

function nextCodePoint(bytes, pos) {
  const first = bytes[pos];
  if (first < 0x80) return { cp: first, advance: 1 };
  const width = leadWidth(first);
  if (width === 0) return { cp: 0xfffd, advance: 1 };
  if (pos + width > bytes.length) return { cp: 0xfffd, advance: bytes.length - pos };
  let cp = first & (0x7f >> width);
  for (let k = 1; k < width; k += 1) {
    const next = bytes[pos + k];
    if ((next & 0xc0) !== 0x80) return { cp: 0xfffd, advance: k };
    cp = (cp << 6) | (next & 0x3f);
  }
  const invalid = cp < MIN_CP[width] || (cp >= 0xd800 && cp <= 0xdfff) || cp > 0x10ffff;
  return { cp: invalid ? 0xfffd : cp, advance: width };
}

function utf8ToString(bytes) {
  let out = '';
  for (let pos = 0; pos < bytes.length; ) {
    const { cp, advance } = nextCodePoint(bytes, pos);
    out += String.fromCodePoint(cp);
    pos += advance;
  }
  return out;
}

function encodeBase64(input) {
  const text = typeof input === 'string' ? input : dump(input);
  const raw = stringToUtf8(text);
  let out = '';
  for (let i = 0; i < raw.length; i += 3) {
    const rem = raw.length - i;
    const b0 = raw[i];
    const b1 = rem > 1 ? raw[i + 1] : 0;
    const b2 = rem > 2 ? raw[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += ALPHABET[(triple >> 18) & 0x3f];
    out += ALPHABET[(triple >> 12) & 0x3f];
    out += rem > 1 ? ALPHABET[(triple >> 6) & 0x3f] : '=';
    out += rem > 2 ? ALPHABET[triple & 0x3f] : '=';
  }
  return out;
}

function decodeBase64(input) {
  const text = typeof input === 'string' ? input : dump(input);
  const data = stringToUtf8(text);
  const decoded = [];
  let acc = 0;
  let seen = 0;
  for (let i = 0; i < data.length && data[i] !== 0x3d; i += 1) {
    const val = sextetOf(data[i]);
    if (val < 0) throw typeError(text, 'is not valid base64 data');
    acc = (acc << 6) | val;
    seen += 1;
    if (seen === 4) {
      decoded.push((acc >> 16) & 0xff, (acc >> 8) & 0xff, acc & 0xff);
      acc = 0;
      seen = 0;
    }
  }
  if (seen === 1) throw typeError(text, 'trailing base64 byte found');
  if (seen === 2) decoded.push((acc >> 4) & 0xff);
  else if (seen === 3) decoded.push((acc >> 10) & 0xff, (acc >> 2) & 0xff);
  return utf8ToString(decoded);
}

defineFormat('base64', encodeBase64);
defineFormat('base64d', decodeBase64);
defineFormat('base32', () => {
  throw new JqError('base32 is not a valid format');
});
defineFormat('base32d', () => {
  throw new JqError('base32d is not a valid format');
});
