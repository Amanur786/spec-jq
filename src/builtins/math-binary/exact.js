// L66-math-binary: exact arithmetic on doubles, for fma's single rounding. A finite double is m * 2^e with m a BigInt;
// a sum of such terms is exact; toDouble rounds one, half to even, to the nearest double, subnormals and overflow
// included, exactly as one IEEE rounding of the exact result would.

const view = new DataView(new ArrayBuffer(8));
const BIAS = 1023;
const MANTISSA_BITS = 52n;
const MIN_EXPONENT = -1074;

/** The bits of the double `x`, as a BigInt. */
export function bitsOf(x) {
  view.setFloat64(0, x);
  return view.getBigUint64(0);
}

/** The double whose bits are `bits`. */
export function fromBits(bits) {
  view.setBigUint64(0, bits);
  return view.getFloat64(0);
}

/** A finite double `x` as {m, e}: x = m * 2^e exactly, m a signed BigInt. */
export function decompose(x) {
  const bits = bitsOf(x);
  const negative = bits >> 63n === 1n;
  const biased = Number((bits >> MANTISSA_BITS) & 0x7ffn);
  const fraction = bits & ((1n << MANTISSA_BITS) - 1n);
  const m = biased === 0 ? fraction : fraction | (1n << MANTISSA_BITS);
  const e = (biased === 0 ? 1 : biased) - BIAS - 52;
  return { m: negative ? -m : m, e };
}

function bitLength(n) {
  return n.toString(2).length;
}

// q * 2^lsb as a double, q a non-negative BigInt below 2^53 (or 2^53 itself).
function compose(q, lsb, negative) {
  let mantissa = q;
  let exponent = lsb;
  if (mantissa === 1n << 53n) {
    mantissa >>= 1n;
    exponent += 1;
  }
  let bits;
  if (mantissa >= 1n << MANTISSA_BITS) {
    const biased = exponent + 52 + BIAS;
    if (biased >= 0x7ff) return negative ? -Infinity : Infinity;
    bits = (BigInt(biased) << MANTISSA_BITS) | (mantissa - (1n << MANTISSA_BITS));
  } else {
    bits = mantissa;
  }
  return fromBits(negative ? bits | (1n << 63n) : bits);
}

/** The double nearest n * 2^e (n a signed BigInt, not zero), a tie to the even one. */
export function toDouble(n, e) {
  const negative = n < 0n;
  const abs = negative ? -n : n;
  const lsb = Math.max(e + bitLength(abs) - 53, MIN_EXPONENT);
  const shift = lsb - e;
  if (shift <= 0) return compose(abs << BigInt(-shift), lsb, negative);
  const big = BigInt(shift);
  let q = abs >> big;
  const rest = abs - (q << big);
  const half = 1n << (big - 1n);
  if (rest > half || (rest === half && (q & 1n) === 1n)) q += 1n;
  return compose(q, lsb, negative);
}
