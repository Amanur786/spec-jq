// Correctly rounded sin, cos, tan, atan, asin and acos in BigInt fixed point (see fixed.js). sin, cos and tan reduce
// their argument exactly modulo pi/2 against 1344 bits of pi, so even 1e300 keeps about 190 good bits; a tiny
// argument is taken relative to its own size, so the subnormals round right too.

import { HALF_PI, UNIT, W, exactOf, fixedOf, pi, roundFixed, width } from './fixed.js';

const TINY = -26;

/** [sin, cos] of r / UNIT, |r| <= UNIT, both as fixed point. */
function sinCos(r) {
  let s = 0n;
  let c = 0n;
  let term = UNIT;
  for (let n = 1n; term !== 0n; n += 2n) {
    c += term;
    term = (term * r) / (UNIT * n);
    s += term;
    term = -(term * r) / (UNIT * (n + 1n));
  }
  return [s, c];
}

/** x (1 + c1 x^2 + c2 x^4), relative to x, for a tiny x (|x| < 2^-26); `c` holds [num, den] pairs. */
function tinySeries(x, c) {
  const a = exactOf(x);
  const x2 = fixedOf({ m: a.m * a.m, e: 2 * a.e });
  let factor = UNIT;
  let power = UNIT;
  for (const [num, den] of c) {
    power = (power * x2) / UNIT;
    factor += (power * num) / den;
  }
  return roundFixed(a.m * factor, Number(W) - a.e, a.neg);
}

/** x reduced modulo pi/2: [r as fixed point (|r| <= pi/4), the quadrant 0..3]. */
function reduce(x) {
  const a = exactOf(x);
  const frac = 1344n;
  const big = fixedOf(a, frac);
  const p = pi() >> 1n;
  const q = (big + (p >> 1n)) / p;
  const r = (big - q * p) >> (frac - W);
  const quadrant = Number(q & 3n);
  return a.neg ? [-r, (4 - quadrant) & 3] : [r, quadrant];
}

function trig(x, which) {
  const [r, quadrant] = reduce(x);
  const [s, c] = sinCos(r);
  let v;
  if (which === 2) v = quadrant & 1 ? (-c * UNIT) / s : (s * UNIT) / c;
  else v = [[s, c], [c, -s], [-s, -c], [-c, s]][quadrant][which];
  return roundFixed(v < 0n ? -v : v, Number(W), v < 0n);
}

const isTiny = (x) => x !== 0 && Math.abs(x) < 2 ** TINY;

export function sin(x) {
  if (x === 0 || !Number.isFinite(x)) return x === 0 ? x : NaN;
  return isTiny(x) ? tinySeries(x, [[-1n, 6n], [1n, 120n]]) : trig(x, 0);
}

export function cos(x) {
  if (!Number.isFinite(x)) return NaN;
  return x === 0 ? 1 : trig(x, 1);
}

export function tan(x) {
  if (x === 0 || !Number.isFinite(x)) return x === 0 ? x : NaN;
  return isTiny(x) ? tinySeries(x, [[1n, 3n], [2n, 15n]]) : trig(x, 2);
}

const ATAN_GRID = [];
/** atan(u / UNIT) * UNIT for 0 <= u <= UNIT: tan(pi/8) folds to [0, 0.4143), a grid point j/16, and the series. */
function atanUnit(u) {
  let base = 0n;
  let v = u;
  if (v * 1000n > UNIT * 414n) {
    base = HALF_PI() >> 1n;
    v = ((v - UNIT) * UNIT) / (v + UNIT);
  }
  const neg = v < 0n;
  const av = neg ? -v : v;
  const j = (av * 16n + (UNIT >> 1n)) / UNIT;
  const c = (j * UNIT) / 16n;
  const t = ((av - c) * UNIT) / (UNIT + (av * c) / UNIT);
  ATAN_GRID[Number(j)] ??= j === 0n ? 0n : atanSeries(c);
  const angle = ATAN_GRID[Number(j)] + atanSeries(t);
  return base + (neg ? -angle : angle);
}

function atanSeries(t) {
  const t2 = (t * t) / UNIT;
  let sum = 0n;
  let power = t;
  for (let k = 1n; power !== 0n; k += 2n) {
    sum += (k & 2n) === 0n ? power / k : -(power / k);
    power = (power * t2) / UNIT;
  }
  return sum;
}

export function atan(x) {
  if (Number.isNaN(x) || x === 0) return x;
  if (!Number.isFinite(x)) return x > 0 ? Math.PI / 2 : -Math.PI / 2;
  if (isTiny(x)) return tinySeries(x, [[-1n, 3n], [1n, 5n]]);
  const u = fixedOf(exactOf(x));
  const v = u <= UNIT ? atanUnit(u) : HALF_PI() - atanUnit((UNIT * UNIT) / u);
  return roundFixed(v, Number(W), x < 0);
}

/** asin(|x|) as fixed point, |x| <= 1 and not tiny: atan(|x| / sqrt(1 - x^2)). */
function asinFixed(x) {
  const u = fixedOf(exactOf(x));
  const d2 = UNIT * UNIT - u * u;
  let d = 1n << BigInt((width(d2) >> 1) + 1);
  for (let next = (d + d2 / d) >> 1n; next < d; next = (d + d2 / d) >> 1n) d = next;
  if (d === 0n) return HALF_PI();
  return u <= d ? atanUnit((u * UNIT) / d) : HALF_PI() - atanUnit((d * UNIT) / u);
}

export function asin(x) {
  if (Number.isNaN(x) || x === 0) return x;
  if (!(Math.abs(x) <= 1)) return NaN;
  if (isTiny(x)) return tinySeries(x, [[1n, 6n], [3n, 40n]]);
  return roundFixed(Math.abs(x) === 1 ? HALF_PI() : asinFixed(x), Number(W), x < 0);
}

export function acos(x) {
  if (Number.isNaN(x) || !(Math.abs(x) <= 1)) return NaN;
  if (x === 1 || x === -1) return x === 1 ? 0 : Math.PI;
  if (x === 0 || isTiny(x)) {
    const small = x === 0 ? 0n : fixedOf(exactOf(x));
    return roundFixed(x < 0 ? HALF_PI() + small : HALF_PI() - small, Number(W));
  }
  const a = asinFixed(x);
  return roundFixed(x < 0 ? HALF_PI() + a : HALF_PI() - a, Number(W));
}
