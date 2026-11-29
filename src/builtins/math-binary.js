// L66-math-binary: the builtins pow, atan2, fmin, fmax, fmod, hypot, copysign, fdim, drem, nextafter, nexttoward and
// remainder (/2), and fma/3. Its row is in DESIGN.md "Leaves".
//
// Each is one of jq-1.8.2's LIBM_DDD or LIBM_DDDD wrappers (src/builtin.c): a C-coded builtin, so it runs once for
// each combination of its arguments' outputs, the first argument varying fastest; its input is ignored; the first
// argument that is not a number raises `<type> (<value>) number required`; and the C function of the same name
// gives the answer. The C semantics kept here where JavaScript's differ:
//
// - pow: pow(1, y) and pow(-1, +-infinity) are 1, NaN included (JavaScript gives NaN).
// - fmin and fmax ignore a NaN argument; between equal arguments (a tie of zeros) they give the first.
// - fmod is JavaScript's `%`, which is C's fmod exactly.
// - remainder and drem round the quotient half to even (IEEE remainder), the sign of a zero result that of x.
// - copysign reads the sign bit, so a negative zero counts as negative.
// - nextafter and nexttoward step to the neighbouring double toward y.
// - fma rounds x * y + z once, computed exactly (math-binary/exact.js).

import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { bitsOf, decompose, fromBits, toDouble } from './math-binary/exact.js';

function pow(x, y) {
  if (x === 1 || (x === -1 && (y === Infinity || y === -Infinity))) return 1;
  return x ** y;
}

function fmin(x, y) {
  if (Number.isNaN(x)) return y;
  if (Number.isNaN(y)) return x;
  return y < x ? y : x;
}

function fmax(x, y) {
  if (Number.isNaN(x)) return y;
  if (Number.isNaN(y)) return x;
  return y > x ? y : x;
}

function signBit(x) {
  return bitsOf(x) >> 63n === 1n;
}

function copysign(x, y) {
  const magnitude = Math.abs(x);
  return signBit(y) ? -magnitude : magnitude;
}

function fdim(x, y) {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  return x > y ? x - y : 0;
}

// fdlibm's __ieee754_remainder: x reduced modulo 2|y| first, then once or twice by |y|.
function remainder(x, y) {
  if (Number.isNaN(x) || Number.isNaN(y) || !Number.isFinite(x) || y === 0) return NaN;
  if (!Number.isFinite(y)) return x;
  const p = Math.abs(y);
  let r = Math.abs(x % (2 * p));
  if (r === 0) return x < 0 || Object.is(x, -0) ? -0 : 0;
  if (p < 2 ** -1021) {
    if (r + r > p) {
      r -= p;
      if (r + r >= p) r -= p;
    }
  } else {
    const half = 0.5 * p;
    if (r > half) {
      r -= p;
      if (r >= half) r -= p;
    }
  }
  return x < 0 ? -r : r;
}

function nextafter(x, y) {
  if (Number.isNaN(x) || Number.isNaN(y)) return x + y;
  if (x === y) return y;
  if (x === 0) return y > 0 ? 5e-324 : -5e-324;
  const bits = bitsOf(x);
  const away = x < y === x > 0;
  return fromBits(away ? bits + 1n : bits - 1n);
}

// x * y + z for finite x, y, z with x * y and z not zero: the exact sum, rounded once.
function exactFma(x, y, z) {
  const a = decompose(x);
  const b = decompose(y);
  const c = decompose(z);
  const product = { m: a.m * b.m, e: a.e + b.e };
  const e = Math.min(product.e, c.e);
  const n = (product.m << BigInt(product.e - e)) + (c.m << BigInt(c.e - e));
  return n === 0n ? 0 : toDouble(n, e);
}

function fma(x, y, z) {
  const finite = Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z);
  if (!finite || x === 0 || y === 0) return x * y + z;
  if (z === 0) return x * y;
  return exactFma(x, y, z);
}

const BINARY = {
  pow,
  atan2: Math.atan2,
  fmin,
  fmax,
  fmod: (x, y) => x % y,
  hypot: Math.hypot,
  copysign,
  fdim,
  drem: remainder,
  nextafter,
  nexttoward: nextafter,
  remainder,
};

/** A LIBM_DDD or LIBM_DDDD wrapper: the input ignored, each argument checked to be a number in turn. */
function libm(f) {
  return (input, ...args) => {
    for (const arg of args) if (typeof arg !== 'number') throw typeError(arg, 'number required');
    return f(...args);
  };
}

for (const [name, f] of Object.entries(BINARY)) defineBuiltin({ name, arity: 2, fn: libm(f) });
defineBuiltin({ name: 'fma', arity: 3, fn: libm(fma) });
