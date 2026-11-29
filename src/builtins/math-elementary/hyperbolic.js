// sinh, cosh, asinh, acosh and log10 in fdlibm's algorithms (e_sinh.c, e_cosh.c, s_asinh.c, e_acosh.c, e_log10.c of
// fdlibm 5.3, www.netlib.org/fdlibm), which jq's libm uses too: each step is the C source's double operation in the
// same order, over exp (exp-table.js, the libm's own algorithm), log (correctly rounded: fixed.js) and V8's expm1 and
// log1p (fdlibm's).
//
// Ported from fdlibm, which carries this notice: Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
// Developed at SunPro, a Sun Microsystems, Inc. business. Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice is preserved.

import { exp } from './exp-table.js';
import { log } from './fixed.js';

const expm1 = Math.expm1;
const log1p = Math.log1p;

const LN2 = 0.6931471805599453;
const word = new DataView(new ArrayBuffer(8));

/** The high 32 bits of x with the sign bit cleared. */
function highOf(x) {
  word.setFloat64(0, x);
  return word.getUint32(0) & 0x7fffffff;
}

function bitsOf(x) {
  word.setFloat64(0, x);
  return word.getBigInt64(0);
}

export function sinh(x) {
  const ix = highOf(x);
  if (ix >= 0x7ff00000) return x + x;
  const h = x < 0 ? -0.5 : 0.5;
  const ax = Math.abs(x);
  if (ix < 0x40360000) {
    if (ix < 0x3e300000) return x;
    const t = expm1(ax);
    if (ix < 0x3ff00000) return h * (2.0 * t - (t * t) / (t + 1));
    return h * (t + t / (t + 1));
  }
  if (ix < 0x40862e42) return h * exp(ax);
  if ((bitsOf(x) & 0x7fffffffffffffffn) <= 0x408633ce8fb9f87dn) {
    const w = exp(0.5 * ax);
    const t = h * w;
    return t * w;
  }
  return x * 1.0e307;
}

export function cosh(x) {
  const ix = highOf(x);
  const ax = Math.abs(x);
  if (ix < 0x40360000) {
    if (ix < 0x3fd62e43) {
      if (ix < 0x3c800000) return 1;
      const t = expm1(ax);
      const w = 1 + t;
      return 1 + (t * t) / (w + w);
    }
    const t = exp(ax);
    return 0.5 * t + 0.5 / t;
  }
  if (ix < 0x40862e42) return 0.5 * exp(ax);
  if ((bitsOf(x) & 0x7fffffffffffffffn) <= 0x408633ce8fb9f87dn) {
    const w = exp(0.5 * ax);
    const t = 0.5 * w;
    return t * w;
  }
  return ix >= 0x7ff00000 ? x * x : Infinity;
}

export function asinh(x) {
  const ix = highOf(x);
  if (ix < 0x3e300000) return x;
  let w;
  if (ix > 0x41b00000) {
    if (ix >= 0x7ff00000) return x + x;
    w = log(Math.abs(x)) + LN2;
  } else {
    const xa = Math.abs(x);
    if (ix > 0x40000000) {
      w = log(2.0 * xa + 1 / (Math.sqrt(xa * xa + 1) + xa));
    } else {
      const t = xa * xa;
      w = log1p(xa + t / (1 + Math.sqrt(1 + t)));
    }
  }
  return x < 0 || Object.is(x, -0) ? -Math.abs(w) : Math.abs(w);
}

export function acosh(x) {
  const hx = bitsOf(x);
  if (hx > 0x4000000000000000n) {
    if (hx >= 0x41b0000000000000n) return hx >= 0x7ff0000000000000n ? x + x : log(x) + LN2;
    const t = x * x;
    return log(2.0 * x - 1 / (x + Math.sqrt(t - 1)));
  }
  if (hx > 0x3ff0000000000000n) {
    const t = x - 1;
    return log1p(t + Math.sqrt(2.0 * t + t * t));
  }
  return hx === 0x3ff0000000000000n ? 0 : NaN;
}

const TWO54 = 18014398509481984;
const IVLN10 = 0.4342944819032518;
const LOG10_2HI = 0.30102999566361177;
const LOG10_2LO = 3.694239077158931e-13;

export function log10(x) {
  let hx = bitsOf(x);
  let k = 0;
  let v = x;
  if (hx < 0x0010000000000000n) {
    if ((hx & 0x7fffffffffffffffn) === 0n) return -Infinity;
    if (hx < 0n) return NaN;
    k -= 54;
    v *= TWO54;
    hx = bitsOf(v);
  }
  if (hx >= 0x7ff0000000000000n) return v + v;
  k += Number(hx >> 52n) - 1023;
  const i = k < 0 ? 1 : 0;
  word.setBigUint64(0, (BigInt.asUintN(64, hx) & 0xfffffffffffffn) | (BigInt(0x3ff - i) << 52n));
  const y = k + i;
  const z = y * LOG10_2LO + IVLN10 * log(word.getFloat64(0));
  return z + y * LOG10_2HI;
}
