// Bessel approximations adapted from glibc's e_j0.c and e_j1.c.
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
// Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// Polynomial grouping follows Naohiko Shimizu's fdlibm modifications.

import { J0, J1, Y0, Y1, P0, P1, Q0, Q1 } from './coefficients.js';
import { phaseCosine, sinCos } from './elementary.js';
import { logPositive } from './log.js';

export const INV_SQRT_PI = 0.564189583547756279280;
const TWO_OVER_PI = 0.636619772367581382433;

// The original interval comparisons use the high 32 bits of the double.
const words = new DataView(new ArrayBuffer(8));
function highWord(x) {
  words.setFloat64(0, x);
  return words.getUint32(0);
}

// Sum pairs in ascending powers, retaining libm's evaluation order.
function rational(z, [numerator, denominator]) {
  const z2 = z * z;
  const z4 = z2 * z2;
  const z6 = z4 * z2;
  return polynomial(numerator, z, z2, z4, z6) / polynomial(denominator, z, z2, z4, z6);
}

function polynomial([a, b, c, d, e, f = 0, g], z, z2, z4, z6) {
  const first = a + z * b;
  const second = c + z * d;
  const third = e + z * f;
  const sum = first + z2 * second + z4 * third;
  return g === undefined ? sum : sum + z6 * g;
}

function asymptotic(x, order, secondKind) {
  const [sin, cos] = sinCos(x);
  let sine = order === 0 ? sin - cos : -sin - cos;
  let cosine = order === 0 ? sin + cos : sin - cos;
  const high = highWord(x);
  if (high < 0x7fe00000) {
    // Use the double-angle identity for the term prone to cancellation.
    const product = (order === 0 ? -1 : 1) * phaseCosine(x + x);
    if ((order === 0 ? -1 : 1) * sin * cos > 0) cosine = product / sine;
    else sine = product / cosine;
  }
  const leading = secondKind ? sine : cosine;
  if (high > 0x48000000) return INV_SQRT_PI * leading / Math.sqrt(x);
  const qLeading = order === 0 ? -0.125 : 0.375;
  let p = 1;
  let q = qLeading / x;
  if (high < 0x41b00000) {
    let interval = 0;
    if (high >= 0x40200000) interval = 3;
    else if (high >= 0x40122e8b) interval = 2;
    else if (high >= 0x4006db6d) interval = 1;
    const z = 1 / (x * x);
    p += rational(z, (order === 0 ? P0 : P1)[interval]);
    q = (qLeading + rational(z, (order === 0 ? Q0 : Q1)[interval])) / x;
  }
  const result = secondKind ? p * sine + q * cosine : p * cosine - q * sine;
  return INV_SQRT_PI * result / Math.sqrt(x);
}

export function j0(x) {
  if (!Number.isFinite(x)) return 1 / (x * x);
  x = Math.abs(x);
  if (x >= 2) return asymptotic(x, 0, false);
  if (x < 2 ** -27) return 1;
  if (x < 2 ** -13) return 1 - 0.25 * x * x;
  const z = x * x;
  const correction = rational(z, J0);
  if (x < 1) return 1 + z * (-0.25 + correction);
  const half = 0.5 * x;
  return (1 + half) * (1 - half) + z * correction;
}

export function j1(x) {
  if (!Number.isFinite(x)) return 1 / x;
  const abs = Math.abs(x);
  if (abs >= 2) {
    const result = asymptotic(abs, 1, false);
    return x < 0 ? -result : result;
  }
  if (abs < 2 ** -27) return 0.5 * x;
  const z = x * x;
  const [numerator, denominator] = J1;
  const z2 = z * z;
  const z4 = z2 * z2;
  // Multiply the numerator by x before dividing to preserve rounding.
  const r = polynomial(numerator, z, z2, z4);
  const s = polynomial(denominator, z, z2, z4);
  return x * 0.5 + r * x / s;
}

export function y0(x) {
  if (x === 0) return -Infinity;
  if (x < 0 || Number.isNaN(x)) return NaN;
  if (x === Infinity) return 0;
  if (x >= 2) return asymptotic(x, 0, true);
  const log = logPositive(x);
  if (highWord(x) <= 0x3e400000) return Y0[0][0] + TWO_OVER_PI * log;
  return rational(x * x, Y0) + TWO_OVER_PI * (j0(x) * log);
}

export function y1(x) {
  if (x === 0) return -Infinity;
  if (x < 0 || Number.isNaN(x)) return NaN;
  if (x === Infinity) return 0;
  if (x >= 2) return asymptotic(x, 1, true);
  if (highWord(x) <= 0x3c900000) return -TWO_OVER_PI / x;
  return x * rational(x * x, Y1) + TWO_OVER_PI * (j1(x) * logPositive(x) - 1 / x);
}
