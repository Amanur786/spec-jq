// Evaluate the elementary functions with extra precision so errors in their
// last bit do not propagate through the Bessel approximations and recurrences.

const FRACTION_BITS = 160n;
const UNIT = 1n << FRACTION_BITS;
const TO_DOUBLE = 2 ** -Number(FRACTION_BITS);
const MANTISSA_BIT = 1n << 52n;
const words = new DataView(new ArrayBuffer(8));

export function bitsOf(x) {
  words.setFloat64(0, x);
  return words.getBigUint64(0);
}

export function doubleOf(bits) {
  words.setBigUint64(0, bits);
  return words.getFloat64(0);
}

function decompose(x) {
  const bits = bitsOf(x);
  return [MANTISSA_BIT | (bits & (MANTISSA_BIT - 1n)), (bits >> 52n) - 1023n];
}

// Fused multiply-add for the normal operands used by the trigonometric and log kernels.
// Align the exact significands before rounding their sum once.
export function fused(a, b, c) {
  if (a === 0 || b === 0) return c;
  if (c === 0) return a * b;
  const [ma, ea] = decompose(Math.abs(a));
  const [mb, eb] = decompose(Math.abs(b));
  const [mc, ec] = decompose(Math.abs(c));
  const product = (a < 0) === (b < 0) ? ma * mb : -ma * mb;
  const addend = c < 0 ? -mc : mc;
  const productExponent = ea + eb - 104n;
  const addendExponent = ec - 52n;
  const exponent = productExponent < addendExponent ? productExponent : addendExponent;
  const exact = (product << (productExponent - exponent)) + (addend << (addendExponent - exponent));
  return Number(exact) * 2 ** Number(exponent);
}

function fixedProduct(a, b) {
  return (a * b) >> FRACTION_BITS;
}

// floor((pi / 2) * 2^1280). The extra bits retain the reduced angle for
// double inputs all the way up to Number.MAX_VALUE.
const REDUCTION_BITS = 1280n;
const HALF_PI = 0x1921fb54442d18469898cc51701b839a252049c1114cf98e804177d4c76273644a29410f31c6809bbdf2a33679a748636605614dbe4be286e9fc26adadaa3848bc90b6aecc4bcfd8de89885d34c6fdad617feb96de80d6fdbdc70d7f6b5133f4b5d3e4822f8963fcc9250cca3d9c8b67b8400f97142c77e0b31b4906c38aba734d22c7f51fa499ebf06caba47b9475b2c38c5e6ac410aa5773daa520ee12d2cdan;

// For finite x >= 2, subtract the nearest multiple of pi/2 and keep
// the reduced angle in [-pi/4, pi/4] at fixed-point precision.
function reduceAngle(x) {
  const [mantissa, exponent] = decompose(x);
  const scaled = mantissa << (REDUCTION_BITS + exponent - 52n);
  const quadrant = (scaled + HALF_PI / 2n) / HALF_PI;
  const angle = (scaled - quadrant * HALF_PI) >> (REDUCTION_BITS - FRACTION_BITS);
  return [quadrant & 3n, angle];
}

function taylorPair(angle) {
  const square = -fixedProduct(angle, angle);
  let sinTerm = angle;
  let cosTerm = UNIT;
  let sin = sinTerm;
  let cos = cosTerm;
  for (let i = 2n; cosTerm !== 0n; i += 2n) {
    sinTerm = fixedProduct(sinTerm, square) / (i * (i + 1n));
    cosTerm = fixedProduct(cosTerm, square) / (i * (i - 1n));
    sin += sinTerm;
    cos += cosTerm;
  }
  return [sin, cos];
}

export function sinCos(x) {
  const [quadrant, angle] = reduceAngle(x);
  const s = reducedPhase(angle, true);
  const c = reducedPhase(angle, false);
  switch (quadrant) {
    case 0n: return [s, c];
    case 1n: return [c, -s];
    case 2n: return [-s, -c];
    default: return [-c, s];
  }
}

// A table of sine and cosine values at multiples of 1/128, split
// into a binary64 value and its rounding residual.
const anchors = new Map();
function anchorAt(index) {
  if (!anchors.has(index)) {
    const angle = BigInt(index) * (UNIT / 128n);
    anchors.set(index, taylorPair(angle).map(splitFixed));
  }
  return anchors.get(index);
}

function splitFixed(value) {
  const high = Number(value) * TO_DOUBLE;
  const low = Number(value - BigInt(high / TO_DOUBLE)) * TO_DOUBLE;
  return [high, low];
}

// Evaluate the angle addition formulas at the nearest 1/128 radian
// anchor. Keep the corrections separate until the final addition.
function localPhase(delta, low) {
  const square = delta * delta;
  const sinPoly = fused(square, 0.008333332142857223, -0.16666666666666488);
  const cosPoly = fused(square, fused(square, 0.001388888740079376, -0.04166666666666644), 0.5);
  return [
    delta + fused(delta * square, sinPoly, low),
    fused(delta, low, square * cosPoly),
  ];
}

// At small reduced angles the sine polynomial can be evaluated directly.
function smallSine(high, low) {
  const square = high * high;
  let poly = fused(square, -2.5022014848318398e-8, 2.755729806860771e-6);
  poly = fused(square, poly, -0.00019841269834414642);
  poly = fused(square, poly, 0.008333333333332329);
  poly = fused(square, poly, -0.16666666666666666);
  return high + fused(square, fused(poly, high, -0.5 * low), low);
}

function reducedPhase(angle, sine) {
  const negative = angle < 0n;
  const magnitude = negative ? -angle : angle;
  const [high, low] = splitFixed(magnitude);
  if (sine && high < 0.126) return smallSine(negative ? -high : high, negative ? -low : low);
  const index = Math.round(high * 128);
  const [[sin, sinError], [cos, cosError]] = anchorAt(index);
  const delta = high - index / 128;
  if (sine) {
    const [sinDelta, cosLoss] = localPhase(delta, low);
    const mixed = fused(sinDelta, cosError, sinError);
    const result = sin + fused(cos, sinDelta, fused(-sin, cosLoss, mixed));
    return negative ? -result : result;
  }
  const [sinDelta, cosLoss] = localPhase(delta + low, 0);
  const mixed = fused(-sinDelta, sinError, cosError);
  return cos + fused(-sin, sinDelta, fused(-cos, cosLoss, mixed));
}

export function phaseCosine(x) {
  const [quadrant, angle] = reduceAngle(x);
  if (quadrant & 1n) {
    const sine = reducedPhase(angle, true);
    return quadrant === 1n ? -sine : sine;
  }
  const cosine = reducedPhase(angle, false);
  return quadrant === 2n ? -cosine : cosine;
}
