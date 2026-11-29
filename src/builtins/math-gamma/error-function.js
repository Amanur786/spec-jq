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
import { exp } from './exponential.js';

const PP = [
  0.12837916709551256, -0.3250421072470015, -0.02848174957559851,
  -0.005770270296489442, -2.3763016656650163e-05,
];
const QQ = [
  1, 0.39791722395915535, 0.0650222499887673,
  0.005081306281875766, 0.00013249473800432164, -3.960228278775368e-06,
];
const PA = [
  -0.0023621185607526594, 0.41485611868374833, -0.3722078760357013,
  0.31834661990116175, -0.11089469428239668, 0.035478304325618236,
  -0.002166375594868791,
];
const QA = [
  1, 0.10642088040084423, 0.540397917702171,
  0.07182865441419627, 0.12617121980876164, 0.01363708391202905,
  0.011984499846799107,
];
const RA = [
  -0.009864944034847148, -0.6938585727071818, -10.558626225323291,
  -62.375332450326006, -162.39666946257347, -184.60509290671104,
  -81.2874355063066, -9.814329344169145,
];
const SA = [
  1, 19.651271667439257, 137.65775414351904,
  434.56587747522923, 645.3872717332679, 429.00814002756783,
  108.63500554177944, 6.570249770319282, -0.0604244152148581,
];
const RB = [
  -0.0098649429247001, -0.799283237680523, -17.757954917754752,
  -160.63638485582192, -637.5664433683896, -1025.0951316110772,
  -483.5191916086514,
];
const SB = [
  1, 30.33806074348246, 325.7925129965739,
  1536.729586084437, 3199.8582195085955, 2553.0504064331644,
  474.52854120695537, -22.44095244658582,
];

const ERF_AT_ONE_BASE = 0.8450629115104675;
const TINY_LINEAR = 0.1283791670955126;
const TINY_SCALED_LIMIT = 2 ** -1015;

// Evaluate adjacent coefficient pairs, then sum in increasing powers.
// The grouping also keeps intermediate rounding in line with libm.
function pairedPolynomial(x, coefficients) {
  const square = x * x;
  let sum = coefficients[0] + x * coefficients[1];
  const fourth = square * square;
  const powers = [square, fourth, fourth * square, fourth * fourth];
  for (let i = 2; i < coefficients.length; i += 2) {
    const pair = i + 1 < coefficients.length ? coefficients[i] + x * coefficients[i + 1] : coefficients[i];
    sum += powers[i / 2 - 1] * pair;
  }
  return sum;
}

function correctionAtZero(x) {
  const square = x * x;
  return x * (pairedPolynomial(square, PP) / pairedPolynomial(square, QQ));
}

function correctionAtOne(x) {
  const offset = x - 1;
  return pairedPolynomial(offset, PA) / pairedPolynomial(offset, QA);
}

function complementaryTail(x, threshold) {
  const inverseSquare = 1 / (x * x);
  const [numerator, denominator] = x < threshold ? [RA, SA] : [RB, SB];
  const ratio = pairedPolynomial(inverseSquare, numerator) / pairedPolynomial(inverseSquare, denominator);
  // Drop the low 32 bits so the leading square is exact in binary64.
  const unit = 2 ** (Math.floor(Math.log2(x)) - 20);
  const high = Math.trunc(x / unit) * unit;
  return exp(-high * high - 0.5625) * exp((high - x) * (high + x) + ratio) / x;
}

export function erf(x) {
  const magnitude = Math.abs(x);
  if (magnitude < 2 ** -28) {
    if (x === 0) return x;
    if (magnitude < TINY_SCALED_LIMIT) return (16 * x + (16 * TINY_LINEAR) * x) / 16;
    return x + TINY_LINEAR * x;
  }
  if (magnitude < 0.84375) return x + correctionAtZero(x);
  if (magnitude < 1.25) return Math.sign(x) * (ERF_AT_ONE_BASE + correctionAtOne(magnitude));
  if (magnitude >= 6) return Math.sign(x);
  return Math.sign(x) * (1 - complementaryTail(magnitude, 2.8571434020996094));
}

export function erfc(x) {
  const magnitude = Math.abs(x);
  if (magnitude < 2 ** -56) return 1 - x;
  if (magnitude < 0.84375) {
    const correction = correctionAtZero(x);
    return x < 0.25 ? 1 - (x + correction) : 0.5 - (x - 0.5 + correction);
  }
  if (magnitude < 1.25) {
    const correction = correctionAtOne(magnitude);
    return x < 0 ? 1 + (ERF_AT_ONE_BASE + correction) : (1 - ERF_AT_ONE_BASE) - correction;
  }
  if (x <= -6) return 2;
  if (x >= 28) return 0;
  const tail = complementaryTail(magnitude, 2.8571414947509766);
  return x < 0 ? 2 - tail : tail;
}
