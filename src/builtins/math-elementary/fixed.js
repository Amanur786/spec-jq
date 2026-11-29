// Correctly rounded log, log2, sin, cos, tan, atan, asin and acos, which is what glibc 2.39 answers for nearly
// every argument (its versions of these are accurate to about half an ulp), while V8's Math versions (fdlibm's)
// miss the last bit in a few cases in a hundred. Each function works in binary fixed point on BigInts: the double
// argument is taken exactly, the result is computed to about 190 bits from its Taylor (or atanh) series after an
// exact argument reduction, and rounded once to the nearest double.

const W = 192n;
const UNIT = 1n << W;
const bits = new DataView(new ArrayBuffer(8));

const width = (n) => n.toString(2).length;

/** The finite nonzero double x as {neg, m, e}: |x| = m * 2^e, m a positive BigInt. */
function exactOf(x) {
  bits.setFloat64(0, x);
  const word = bits.getBigUint64(0);
  const biased = Number((word >> 52n) & 0x7ffn);
  const low = word & 0xfffffffffffffn;
  return biased === 0 ? { neg: x < 0, m: low, e: -1074 } : { neg: x < 0, m: low | (1n << 52n), e: biased - 1075 };
}

/** |x| as fixed point with `frac` fraction bits (truncated). */
function fixedOf({ m, e }, frac = W) {
  const shift = BigInt(e) + frac;
  return shift >= 0n ? m << shift : m >> -shift;
}

/** The double nearest (-1)^neg * n * 2^-scale for a BigInt n >= 0 (its bits past the double's precision decide). */
export function roundFixed(n, scale, neg = false) {
  if (n === 0n) return neg ? -0 : 0;
  const top = width(n) - 1 - scale;
  const keep = top < -1022 ? 52 + (top + 1022) : 52;
  const drop = width(n) - 1 - keep;
  let q = n;
  let e = -scale;
  if (drop > 0) {
    const d = BigInt(drop);
    q = n >> d;
    const rest = n - (q << d);
    const half = 1n << (d - 1n);
    if (rest > half || (rest === half && (q & 1n) === 1n)) q += 1n;
    e += drop;
  }
  const value = e < -1022 ? Number(q) * 2 ** (e + 1022) * 2 ** -1022 : Number(q) * 2 ** Math.min(e, 1024);
  return neg ? -value : value;
}

// atanh(1/k) * 2^frac, for the constants.
function acoth(k, frac) {
  const one = 1n << frac;
  let sum = 0n;
  let power = one / k;
  for (let j = 1n; power > 0n; j += 2n) {
    sum += power / j;
    power /= k * k;
  }
  return sum;
}

const LN2 = (2n * acoth(3n, W + 32n)) >> 32n;
const PI_FRAC = 1344n;
let piFine = 0n;
/** pi with PI_FRAC fraction bits (Machin's formula), made once. */
function pi() {
  if (piFine === 0n) {
    const atanInv = (k) => {
      const one = 1n << (PI_FRAC + 16n);
      let sum = 0n;
      let power = one / k;
      for (let j = 1n; power > 0n; j += 2n) {
        sum += (j & 2n) === 0n ? power / j : -(power / j);
        power /= k * k;
      }
      return sum;
    };
    piFine = (16n * atanInv(5n) - 4n * atanInv(239n)) >> 16n;
  }
  return piFine;
}
const HALF_PI = () => pi() >> (PI_FRAC - W + 1n);

/** [log(M) * UNIT as fixed point, k] with x = M * 2^k and M in [sqrt(1/2), sqrt(2)), for a finite x > 0. */
function logParts(x) {
  const a = exactOf(x);
  const lead = width(a.m) - 1;
  let mant = a.m << (W - BigInt(lead));
  let k = a.e + lead;
  if (mant * mant > (UNIT * UNIT) << 1n) {
    mant >>= 1n;
    k += 1;
  }
  const s = ((mant - UNIT) * UNIT) / (mant + UNIT);
  const s2 = (s * s) / UNIT;
  let sum = 0n;
  let power = s;
  for (let j = 1n; power !== 0n; j += 2n) {
    sum += power / j;
    power = (power * s2) / UNIT;
  }
  return [2n * sum, k];
}

function logDomain(x) {
  if (Number.isNaN(x) || x < 0) return NaN;
  if (x === 0) return -Infinity;
  return x === Infinity ? x : null;
}

/** log(x), correctly rounded. */
export function log(x) {
  const special = logDomain(x);
  if (special !== null) return special;
  const [lm, k] = logParts(x);
  const v = lm + BigInt(k) * LN2;
  return roundFixed(v < 0n ? -v : v, Number(W), v < 0n);
}

/** log2(x), correctly rounded (exact for a power of two). */
export function log2(x) {
  const special = logDomain(x);
  if (special !== null) return special;
  const [lm, k] = logParts(x);
  const v = (BigInt(k) << W) + (lm << W) / LN2;
  return roundFixed(v < 0n ? -v : v, Number(W), v < 0n);
}

export { exactOf, fixedOf, pi, HALF_PI, UNIT, W, width };

/** fma(a, b, c): a * b + c rounded once, as the FMA instructions glibc's x86-64 build uses compute it. */
export function fusedMultiplyAdd(a, b, c) {
  if (a === 0 || b === 0 || c === 0 || !Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) {
    return a * b + c;
  }
  const pa = exactOf(a);
  const pb = exactOf(b);
  const pc = exactOf(c);
  const pe = pa.e + pb.e;
  const low = Math.min(pe, pc.e);
  const product = (pa.m * pb.m) << BigInt(pe - low);
  const addend = pc.m << BigInt(pc.e - low);
  const sum = (pa.neg !== pb.neg ? -product : product) + (pc.neg ? -addend : addend);
  if (sum === 0n) return 0;
  return roundFixed(sum < 0n ? -sum : sum, -low, sum < 0n);
}
