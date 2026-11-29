import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';

const bits = new DataView(new ArrayBuffer(8));

function requireNumber(value) {
  if (typeof value !== 'number') throw typeError(value, 'number required');
  return value;
}

function biasedExponent(value) {
  bits.setFloat64(0, value);
  return (bits.getUint32(0) >>> 20) & 0x7ff;
}

// A nonzero subnormal becomes normal after exact scaling by 2^52.
function binaryExponent(value) {
  const biased = biasedExponent(value);
  return biased === 0 ? biasedExponent(value * 2 ** 52) - 1023 - 52 : biased - 1023;
}

function logb(value) {
  if (value === 0) return -Infinity;
  if (!Number.isFinite(value)) return Math.abs(value);
  return binaryExponent(value);
}

function significand(value) {
  if (value === 0 || !Number.isFinite(value)) return value;
  return value / 2 ** binaryExponent(value);
}

function frexp(value) {
  if (value === 0 || !Number.isFinite(value)) return [value, 0];
  const exponent = binaryExponent(value);
  return [(value / 2 ** exponent) * 0.5, exponent + 1];
}

function modf(value) {
  if (Math.abs(value) === Infinity) return [value < 0 ? -0 : 0, value];
  return [value % 1, Math.trunc(value)];
}

function scaleByPowerOfTwo(value, exponent) {
  if (value === 0 || !Number.isFinite(value)) return value;

  const sourceExponent = binaryExponent(value);
  const targetExponent = sourceExponent + exponent;
  if (targetExponent > 1023) return value < 0 ? -Infinity : Infinity;
  if (targetExponent < -1075) return value < 0 ? -0 : 0;

  const mantissa = value / 2 ** sourceExponent;
  // 2^-1075 alone rounds to zero. Halve the mantissa exactly before rounding.
  if (targetExponent === -1075) return (mantissa * 0.5) * Number.MIN_VALUE;
  return mantissa * 2 ** targetExponent;
}

// The reference binary's C conversion truncates toward zero. Both invalid
// conversions and the most negative integer of the target width underflow here.
function integerExponent(exponent, limit) {
  const truncated = Math.trunc(exponent);
  return truncated >= -limit && truncated < limit ? truncated : -limit;
}

function ldexp(value, exponent) {
  return scaleByPowerOfTwo(value, integerExponent(exponent, 2 ** 31));
}

function scalbln(value, exponent) {
  return scaleByPowerOfTwo(value, integerExponent(exponent, 2 ** 63));
}

function scalb(value, exponent) {
  if (exponent === Infinity) return value * exponent;
  if (exponent === -Infinity) return value / -exponent;
  if (!Number.isInteger(exponent)) return NaN;
  return scaleByPowerOfTwo(value, exponent);
}

for (const [name, compute] of Object.entries({ frexp, modf, logb, significand })) {
  defineBuiltin({ name, arity: 0, fn: (input) => compute(requireNumber(input)) });
}

for (const [name, compute] of Object.entries({ ldexp, scalb, scalbln })) {
  defineBuiltin({
    name,
    arity: 2,
    fn: (_input, value, exponent) => compute(requireNumber(value), requireNumber(exponent)),
  });
}
