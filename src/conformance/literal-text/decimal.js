// Decimal parsing, decNumber to-scientific-string formatting, and 17-digit half-to-even double conversion.

import { LiteralNumber } from '../../core/literal.js';

const DEC_MAX_EMAX = 999999999;

/**
 * parseDecimal(text): parses JSON or jq number text into { sign, digits, exponent }
 * where `digits` drops leading zeros and keeps trailing zeros ('0' for zero),
 * `sign` is 1 or -1, and value is sign * digits * 10^exponent.
 */
export function parseDecimal(text) {
  let s = text;
  let sign = 1;
  if (s.startsWith('-')) {
    sign = -1;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  let expPart = 0;
  const eIdx = s.search(/[eE]/);
  if (eIdx !== -1) {
    const rawExp = s.slice(eIdx + 1);
    const parsedExp = Number(rawExp);
    expPart = Number.isFinite(parsedExp) ? parsedExp : (rawExp.startsWith('-') ? -1e15 : 1e15);
    s = s.slice(0, eIdx);
  }
  const dotIdx = s.indexOf('.');
  let fracLen = 0;
  let rawDigits = s;
  if (dotIdx !== -1) {
    fracLen = s.length - dotIdx - 1;
    rawDigits = s.slice(0, dotIdx) + s.slice(dotIdx + 1);
  }
  const stripped = rawDigits.replace(/^0+/, '');
  const digits = stripped.length === 0 ? '0' : stripped;
  let exponent = expPart - fracLen;
  if (digits === '0' && exponent > DEC_MAX_EMAX) exponent = DEC_MAX_EMAX;
  return { sign, digits, exponent };
}

/**
 * decimalText(decimal): decNumber's to-scientific-string (jv_number_get_literal).
 */
export function decimalText(decimal) {
  const { sign, digits, exponent } = decimal;
  const prefix = sign < 0 ? '-' : '';
  const adj = exponent + digits.length - 1;
  if (exponent <= 0 && adj >= -6) {
    if (exponent === 0) return `${prefix}${digits}`;
    const split = digits.length + exponent;
    if (split > 0) return `${prefix}${digits.slice(0, split)}.${digits.slice(split)}`;
    return `${prefix}0.${'0'.repeat(-split)}${digits}`;
  }
  const mant = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
  const expSign = adj < 0 ? '-' : '+';
  return `${prefix}${mant}E${expSign}${Math.abs(adj)}`;
}

function roundTo17AndDouble(sign, digits, exponent) {
  if (digits === '0') return sign < 0 ? -0 : 0;
  const prefix = sign < 0 ? '-' : '';
  if (digits.length <= 17) return Number(`${prefix}${digits}e${exponent}`);
  const head = digits.slice(0, 17);
  const nextDigit = digits[17];
  const tail = digits.slice(18);
  const gtHalf = nextDigit > '5' || (nextDigit === '5' && /[1-9]/.test(tail));
  const eqHalf = nextDigit === '5' && !/[1-9]/.test(tail);
  const roundUp = gtHalf || (eqHalf && Number(head[16]) % 2 === 1);
  const rounded = BigInt(head) + (roundUp ? 1n : 0n);
  const shiftExp = exponent + (digits.length - 17);
  return Number(`${prefix}${rounded.toString()}e${shiftExp}`);
}

/**
 * literalOf(decimal): LiteralNumber with jq's 17-sig-digit rounded double and decNumber text.
 */
export function literalOf(decimal) {
  const val = roundTo17AndDouble(decimal.sign, decimal.digits, decimal.exponent);
  return new LiteralNumber(val, decimalText(decimal));
}

/**
 * literalFromText(text): LiteralNumber for a decimal text, or ±Infinity when its adjusted exponent
 * overflows decNumber's DEC_MAX_EMAX (999999999), matching jvp_literal_number_new / jvp_literal_number_literal.
 */
export function literalFromText(text) {
  const dec = parseDecimal(text);
  const adj = dec.exponent + dec.digits.length - 1;
  if (dec.digits !== '0' && adj > DEC_MAX_EMAX) return dec.sign < 0 ? -Infinity : Infinity;
  return literalOf(dec);
}
