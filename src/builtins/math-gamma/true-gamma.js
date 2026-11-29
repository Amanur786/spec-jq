import { log } from './logarithm.js';
import { gammaSign, logGamma } from './log-gamma.js';
import { exp, exp2 } from './exponential.js';
import { mantissaPower, productPair, sinPi, successiveProduct } from './precision.js';

// Bernoulli coefficients B(2k) / (2k * (2k - 1)) in Stirling's series.
const STIRLING = [1 / 12, -1 / 360, 1 / 1260, -1 / 1680, 1 / 1188, -691 / 360360];
const PI_TAIL = 1.2246467991473532e-16;

function dividePairs(a, aError, b, bError) {
  const quotient = a / b;
  const [product, error] = productPair(quotient, b);
  const correction = (aError * b - bError * a) / (b * b);
  const sum = quotient + correction;
  const tail = ((a - product) - error) / b + (correction - (sum - quotient));
  const rounded = sum + tail;
  return [rounded, tail - (rounded - sum)];
}

function stirlingCorrection(x) {
  const square = x * x;
  let correction = STIRLING.at(-1);
  for (let i = STIRLING.length - 2; i >= 0; i--) correction = correction / square + STIRLING[i];
  return correction / x;
}

// Return gamma as a significand and a power of two, so reflection can
// use large positive gamma values without overflowing first.
function stirlingGamma(x) {
  const count = Math.max(0, Math.ceil(12 - x));
  const shifted = x + count;
  const offset = x - (shifted - count);
  const [product, relativeError] = count === 0 ? [1, 0] : successiveProduct(shifted - count, offset, count);

  // Split x^x into a power of two and factors that fit in a double.
  const binaryExponent = Math.floor(Math.log2(shifted * Math.SQRT2));
  const mantissa = shifted / 2 ** binaryExponent;
  const whole = Math.round(shifted);
  const exponent = binaryExponent * whole;
  const [power, powerError] = productPair(mantissaPower(mantissa, shifted), exp2(binaryExponent * (shifted - whole)));
  const [decay, decayError] = productPair(exp(-shifted), Math.sqrt(2 * Math.PI / shifted));
  const [leading, leadingError] = productPair(power, decay);
  const cross = power * decayError + decay * powerError;
  const combined = leading + cross;
  // Keep the expansion in the same rounding order as the reference libm.
  const combinedError = leadingError - (cross - (combined - leading));
  const [scaled, scaledError] = dividePairs(combined, combinedError, product, product * relativeError);
  const correction = Math.expm1(offset * log(shifted) + stirlingCorrection(shifted));
  return [scaled + (scaledError + scaled * correction), exponent];
}

function positiveGamma(x) {
  if (x < 0.5) return [exp(logGamma(x + 1)) / x, 0];
  if (x <= 1.5) return [exp(logGamma(x)), 0];
  if (x < 6.5) {
    const count = Math.ceil(x - 1.5);
    const reduced = x - count;
    const [product, relativeError] = successiveProduct(reduced, 0, count);
    return [exp(logGamma(reduced)) * product * (1 + relativeError), 0];
  }
  return stirlingGamma(x);
}

function scaleByPowerOfTwo(value, exponent) {
  const safeExponent = Math.max(-1022, Math.min(1023, exponent));
  return (value * 2 ** (exponent - safeExponent)) * 2 ** safeExponent;
}

function reflectedGamma(x) {
  const sign = gammaSign(x);
  if (x <= -184) return sign * 0;
  const magnitude = -x;
  const fraction = magnitude % 1;
  const sine = sinPi(Math.min(fraction, 1 - fraction));
  const [gamma, exponent] = positiveGamma(magnitude);
  const [product, productError] = productPair(sine, gamma);
  const [denominator, denominatorError] = productPair(product, magnitude);
  const [ratio] = dividePairs(Math.PI, PI_TAIL, denominator, denominatorError + magnitude * productError);
  return sign * scaleByPowerOfTwo(ratio, -exponent);
}

export function trueGamma(x) {
  if (Math.abs(x) <= 2 ** -54) return 1 / x;
  if (x >= 172) return Infinity;
  if (Number.isNaN(x) || x === -Infinity || (x < 0 && Number.isInteger(x))) return NaN;
  if (x < 0) return reflectedGamma(x);
  const [gamma, exponent] = positiveGamma(x);
  return scaleByPowerOfTwo(gamma, exponent);
}
