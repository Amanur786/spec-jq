const SPLITTER = 2 ** 27 + 1;

function highPart(x) {
  const scaled = x * SPLITTER;
  return scaled - (scaled - x);
}

// Error-free product for the normal-range operands used by Stirling's formula.
export function productPair(a, b) {
  const product = a * b;
  const aHigh = highPart(a);
  const bHigh = highPart(b);
  const aLow = a - aHigh;
  const bLow = b - bHigh;
  const error = (((aHigh * bHigh - product) + aHigh * bLow) + aLow * bHigh) + aLow * bLow;
  return [product, error];
}

// Extra precision for the power in Stirling's formula. Binary64 pow can
// introduce a rounding error large enough to change the final gamma result.
const FIXED_ONE = 1n << 128n;
const FIXED_LN2 = 235865763225513294137944142764154484399n;

function fixedLogNearOne(x) {
  const mantissa = BigInt(x * 2 ** 53);
  const unit = 1n << 53n;
  const ratio = (mantissa - unit) * FIXED_ONE / (mantissa + unit);
  const ratioSquared = ratio * ratio / FIXED_ONE;
  let term = ratio;
  let sum = term;
  // log(x) = 2 * atanh((x - 1) / (x + 1)).
  for (let denominator = 3n; denominator <= 53n; denominator += 2n) {
    term = term * ratioSquared / FIXED_ONE;
    sum += term / denominator;
  }
  return 2n * sum;
}

// Base is in [sqrt(1/2), sqrt(2)] and exponent is in [12, 184).
export function mantissaPower(base, exponent) {
  const exponentScale = 2 ** 49;
  const powerLog = fixedLogNearOne(base) * BigInt(exponent * exponentScale) / BigInt(exponentScale);
  const adjustment = Math.round(Number(powerLog) / Number(FIXED_LN2));
  const remainder = powerLog - BigInt(adjustment) * FIXED_LN2;
  let term = FIXED_ONE;
  let sum = term;
  for (let i = 1n; i <= 28n; i++) {
    term = term * remainder / (FIXED_ONE * i);
    sum += term;
  }
  return Number(sum) * 2 ** (adjustment - 128);
}

function roundSignificand(value, bits) {
  const discarded = BigInt(value.toString(2).length) - bits;
  if (discarded <= 0n) return value;
  const high = value >> discarded;
  const low = value - (high << discarded);
  const midpoint = 1n << (discarded - 1n);
  const increment = low > midpoint || (low === midpoint && (high & 1n) !== 0n) ? 1n : 0n;
  return (high + increment) << discarded;
}

// The reference libm evaluates this recurrence product with a 64-bit
// significand before splitting it into a binary64 product and relative error.
export function successiveProduct(x, offset, count) {
  const unit = 1n << 64n;
  const factor = BigInt(x * 2 ** 64) + BigInt(offset * 2 ** 64);
  let product = factor;
  for (let i = 1; i < count; i++) {
    product = roundSignificand(product * (factor + BigInt(i) * unit), 64n) / unit;
  }
  const rounded = Number(product) * 2 ** -64;
  const residual = product - BigInt(rounded * 2 ** 64);
  return [rounded, Number(residual) * 2 ** -64 / rounded];
}

// The reflection formulas reduce angles to [-pi/4, pi/4]. Evaluate
// the Taylor series there with a wider accumulator before rounding.
function trigonometricSeries(x, odd) {
  const angle = BigInt(x * 2 ** 128);
  const square = angle * angle / FIXED_ONE;
  let term = odd ? angle : FIXED_ONE;
  let sum = term;
  const first = odd ? 2n : 1n;
  for (let i = first; i <= 30n; i += 2n) {
    term = -term * square / (FIXED_ONE * i * (i + 1n));
    sum += term;
  }
  return Number(sum) * 2 ** -128;
}

export function smallSin(x) {
  return Math.abs(x) < 2 ** -28 ? x : trigonometricSeries(x, true);
}

export function smallCos(x) {
  return trigonometricSeries(x, false);
}


// Argument reduction keeps these remainder angles in the series interval.
export function sinPi(x) {
  return x <= 0.25 ? smallSin(Math.PI * x) : smallCos(Math.PI * (0.5 - x));
}

export function cosPi(x) {
  return x <= 0.25 ? smallCos(Math.PI * x) : smallSin(Math.PI * (0.5 - x));
}
