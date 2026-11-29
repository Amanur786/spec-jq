// Recurrences adapted from glibc's fdlibm e_jn.c.
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
// Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.

import { INV_SQRT_PI, j0, j1, y0, y1 } from './base.js';
import { sinCos } from './elementary.js';
import { logPositive } from './log.js';

function largeArgument(order, x, secondKind) {
  const [sin, cos] = sinCos(x);
  const phase = (order + (secondKind ? 1 : 0)) & 3;
  let term;
  switch (phase) {
    case 0: term = cos + sin; break;
    case 1: term = sin - cos; break;
    case 2: term = -cos - sin; break;
    default: term = cos - sin; break;
  }
  return INV_SQRT_PI * term / Math.sqrt(x);
}

// If the largest possible recurrence correction rounds away at both
// starting values, all remaining steps just cycle through sign changes.
function correctionRoundsAway(value, other, factor) {
  if (value === 0) return false;
  const correction = Math.abs(other) * factor;
  return value + correction === value && value - correction === value;
}

function forward(order, x, previous, current, secondKind) {
  if (order <= 1) return current;
  const factor = Math.min(2 * (order - 1), 0x80000000) / x;
  if (correctionRoundsAway(previous, current, factor) && correctionRoundsAway(current, previous, factor)) {
    const term = (order & 1) === 0 ? previous : current;
    return (order & 2) === 0 ? term : -term;
  }
  for (let i = 1; i < order; i += 1) {
    if (Number.isNaN(current) || (secondKind && current === -Infinity)) break;
    const next = current * (((i + i) | 0) / x) - previous;
    previous = current;
    current = next;
  }
  return current;
}

function tinyArgument(order, x) {
  if (order > 33) return 0;
  const half = 0.5 * x;
  let power = half;
  let factorial = 1;
  for (let i = 2; i <= order; i += 1) {
    factorial *= i;
    power *= half;
  }
  return power / factorial;
}

// Approximate J(n,x)/J(n-1,x) by a continued fraction.
function jRatio(order, x) {
  const twiceOrder = (order + order) | 0;
  const start = twiceOrder / x;
  const step = 2 / x;
  let term = start + step;
  let previous = start;
  let current = start * term - 1;
  let depth = 1;
  while (current < 1e9) {
    depth += 1;
    term += step;
    const next = term * current - previous;
    previous = current;
    current = next;
  }
  let ratio = 0;
  for (let i = (2 * (order + depth)) | 0; i >= twiceOrder; i -= 2) {
    ratio = 1 / (i / x - ratio);
  }
  return ratio;
}

function normalize(ratio, previous, current, x) {
  // Normalize with whichever base function is further away from zero.
  const zero = j0(x);
  const one = j1(x);
  return Math.abs(zero) >= Math.abs(one) ? ratio * zero / current : ratio * one / previous;
}

function backward(order, x) {
  // For x <= n/2, the Bessel series bound (x/2)^n exp(x²/(4(n+1)))/n!
  // is below half the smallest subnormal once n reaches 4096.
  if (order >= 4096 && order <= 0x40000000 && x <= order / 2) {
    return order === 0x40000000 ? -0 : 0;
  }
  let ratio = jRatio(order, x);
  let previous = ratio;
  let current = 1;
  let multiplier = (2 * (order - 1)) | 0;
  const scale = order * logPositive((2 / x) * order) >= 709.782712893384;
  for (let i = order - 1; i > 0; i -= 1) {
    const next = current * multiplier / x - previous;
    previous = current;
    current = next;
    if (scale && current > 1e100) {
      previous /= current;
      ratio /= current;
      current = 1;
    }
    if (Number.isNaN(current)) return NaN;
    // Above 2^30 the doubled order can wrap in C. When the multiplier
    // is negative and decreasing, the recurrence eventually alternates
    // sign with increasing magnitude. An underflowed ratio needs only
    // the signs of the final two terms in that regime.
    if (ratio === 0 && multiplier <= -2 * x && current * previous < 0 &&
        Math.abs(current) >= Math.abs(previous)) {
      const sign = (i & 1) === 0 ? -1 : 1;
      return normalize(ratio, sign * Math.sign(previous), sign * Math.sign(current), x);
    }
    multiplier -= 2;
  }
  return normalize(ratio, previous, current, x);
}

export function jn(order, x) {
  if (Number.isNaN(x)) return x;
  if (order < 0) {
    order = -order;
    x = -x;
  }
  if (order === 0) return j0(x);
  if (order === 1) return j1(x);
  const negative = (order & 1) === 1 && (x < 0 || Object.is(x, -0));
  x = Math.abs(x);
  let result = 0;
  if (x !== 0 && x !== Infinity) {
    if (x >= 2 ** 302) result = largeArgument(order, x, false);
    // Negating INT_MIN in the reference leaves its signed representation
    // unchanged, so the forward branch is taken for every finite x.
    else if (x >= order || order === 0x80000000) result = forward(order, x, j0(x), j1(x), false);
    else if (x < 2 ** -30) result = tinyArgument(order, x);
    else result = backward(order, x);
  }
  return negative ? -result : result;
}

export function yn(order, x) {
  if (Number.isNaN(x) || x < 0) return NaN;
  if (order === 0) return y0(x);
  const negative = order < 0 && (order & 1) === 1;
  // The C library's signed negation leaves INT_MIN unchanged. In the
  // recurrence its loop never starts, while the large-x phase uses n mod 4.
  if (order !== -0x80000000) order = Math.abs(order);
  if (x === 0) return negative ? Infinity : -Infinity;
  if (order === 1) return negative ? -y1(x) : y1(x);
  if (x === Infinity) return 0;
  const result = x >= 2 ** 302
    ? largeArgument(order, x, true)
    : forward(order, x, y0(x), y1(x), true);
  return negative ? -result : result;
}
