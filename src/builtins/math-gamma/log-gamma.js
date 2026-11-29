/*
 * ====================================================
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunPro, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 */

import { log } from './logarithm.js';
import { horner } from './polynomial.js';
import { negativeLogGamma } from './negative-log-gamma.js';
import { sinPi, smallSin, smallCos } from './precision.js';

const A_EVEN = [
  0.07721566490153287, 0.06735230105312927, 0.007385550860814029,
  0.0011927076318336207, 0.00022086279071390839, 2.5214456545125733e-05,
];
const A_ODD = [
  0.3224670334241136, 0.020580808432516733, 0.0028905138367341563,
  0.0005100697921535113, 0.00010801156724758394, 4.4864094961891516e-05,
];
const T_FIRST = [
  0.48383612272381005, -0.032788541075985965, 0.006100538702462913,
  -0.0014034646998923284, 0.00031563207090362595,
];
const T_SECOND = [
  -0.1475877229945939, 0.01797067508118204, -0.0036845201678113826,
  0.000881081882437654, -0.00031275416837512086,
];
const T_THIRD = [
  0.06462494023913339, -0.010314224129834144, 0.0022596478090061247,
  -0.0005385953053567405, 0.0003355291926355191,
];
const U = [
  -0.07721566490153287, 0.6328270640250934, 1.4549225013723477,
  0.9777175279633727, 0.22896372806469245, 0.013381091853678766,
];
const V = [
  1.0, 2.4559779371304113, 2.128489763798934,
  0.7692851504566728, 0.10422264559336913, 0.003217092422824239,
];
const S = [
  -0.07721566490153287, 0.21498241596060885, 0.325778796408931,
  0.14635047265246445, 0.02664227030336386, 0.0018402845140733772,
  3.194753265841009e-05,
];
const R = [
  1.0, 1.3920053346762105, 0.7219355475671381,
  0.17193386563280308, 0.01864591917156529, 0.0007779424963818936,
  7.326684307446256e-06,
];
const W = [
  0.08333333333333297, -0.0027777777772877554, 0.0007936505586430196,
  -0.00059518755745034, 0.0008363399189962821, -0.0016309293409657527,
];

const MINIMUM_X = 1.4616321449683622;
const MINIMUM_Y = -0.12148629053584961;
const MINIMUM_TAIL = -3.6386769970395054e-18;

function nearTwo(offset) {
  const square = offset * offset;
  const remainder = offset * horner(square, A_EVEN) + square * horner(square, A_ODD);
  return remainder - 0.5 * offset;
}

function nearMinimum(offset) {
  const square = offset * offset;
  const cube = square * offset;
  const first = horner(cube, T_FIRST);
  const second = horner(cube, T_SECOND);
  const third = horner(cube, T_THIRD);
  return MINIMUM_Y + (square * first - (MINIMUM_TAIL - cube * (second + offset * third)));
}

function nearOne(offset) {
  return -0.5 * offset + offset * horner(offset, U) / horner(offset, V);
}

function belowTwo(x) {
  // The original boundaries use the high 32 bits of each threshold.
  if (x < 0.9000000953674316) {
    const shift = -log(x);
    if (x >= 0.7315998077392578) return shift + nearTwo(1 - x);
    if (x >= 0.23163998126983643) return shift + nearMinimum(x - (MINIMUM_X - 1));
    return shift + nearOne(x);
  }
  if (x >= 1.7316312789916992) return nearTwo(2 - x);
  if (x >= 1.2316322326660156) return nearMinimum(x - MINIMUM_X);
  return nearOne(x - 1);
}

function throughRecurrence(x) {
  const integer = Math.trunc(x);
  const offset = x - integer;
  const reduced = 0.5 * offset + offset * horner(offset, S) / horner(offset, R);
  let product = 1;
  for (let factor = integer - 1; factor >= 2; factor--) product *= offset + factor;
  return reduced + log(product);
}

function positiveLogGamma(x) {
  if (x < 2 ** -70) return -log(x);
  if (x === 1 || x === 2) return 0;
  if (x < 2) return belowTwo(x);
  if (x < 8) return throughRecurrence(x);
  const shiftedLog = log(x) - 1;
  if (x >= 2 ** 58) return x * shiftedLog;
  const inverse = 1 / x;
  const correction = 0.4189385332046727 + inverse * horner(inverse * inverse, W);
  return (x - 0.5) * shiftedLog + correction;
}

export function gammaSign(x) {
  if (Object.is(x, -0)) return -1;
  if (x < 0 && !Number.isInteger(x) && x !== -Infinity) {
    return Math.trunc(x) % 2 === 0 ? -1 : 1;
  }
  return 1;
}

function negativeSineMagnitude(magnitude) {
  if (magnitude < 0.25) return smallSin(Math.PI * magnitude);
  const reduced = magnitude % 2;
  if (reduced < 0.25) return smallSin(Math.PI * reduced);
  if (reduced < 0.75) return smallCos(Math.PI * (0.5 - reduced));
  if (reduced < 1.25) return sinPi(Math.abs(1 - reduced));
  if (reduced < 1.75) return smallCos(Math.PI * (reduced - 1.5));
  return smallSin(Math.PI * (2 - reduced));
}

export function logGamma(x) {
  if (!Number.isFinite(x)) return x * x;
  if (x === 0 || (x < 0 && Number.isInteger(x))) return Infinity;
  if (x >= 0) return positiveLogGamma(x);

  const magnitude = -x;
  if (magnitude < 2 ** -70) return -log(magnitude);
  if (x < -2 && x > -28) return negativeLogGamma(x);
  const sine = negativeSineMagnitude(magnitude);
  return log(Math.PI / (sine * magnitude)) - positiveLogGamma(magnitude);
}

export function logGammaWithSign(x) {
  return [logGamma(x), gammaSign(x)];
}
