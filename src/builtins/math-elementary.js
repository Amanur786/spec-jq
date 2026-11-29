// L65-math-elementary: the builtins exp, exp2, exp10, expm1, log, log2, log10, log1p and the trigonometric and
// hyperbolic functions. Its row is in DESIGN.md "Leaves".
//
// Each is jq-1.8.2's LIBM_DD builtin (src/builtin.c): a number goes to glibc's libm function, anything else raises
// `<type> (<value>) number required`. A result out of the domain is nan (printed null) and an overflow is infinite
// (printed as the largest double). The answers aim at glibc 2.39's (the libm of jq's static binary):
//
//   log log2 sin cos tan atan asin acos       correctly rounded (math-elementary/fixed.js, trig.js), as glibc's are
//                                             in all but rare cases, where V8's Math versions miss more often
//   exp exp2 exp10                            Arm's algorithm and table, which glibc uses too, to the last bit
//                                             (exp-table.js, ported from musl and Arm's optimized-routines, MIT)
//   sinh cosh asinh acosh log10               fdlibm's code over those exp and log (hyperbolic.js)
//   expm1 log1p tanh atanh                    Math's, which are fdlibm's

import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { exp, exp2, exp10 } from './math-elementary/exp-table.js';
import { log, log2 } from './math-elementary/fixed.js';
import { acosh, asinh, cosh, log10, sinh } from './math-elementary/hyperbolic.js';
import { acos, asin, atan, cos, sin, tan } from './math-elementary/trig.js';

const ELEMENTARY = {
  exp,
  exp2,
  exp10,
  expm1: Math.expm1,
  log,
  log2,
  log10,
  log1p: Math.log1p,
  sin,
  cos,
  tan,
  asin,
  acos,
  atan,
  sinh,
  cosh,
  tanh: Math.tanh,
  asinh,
  acosh,
  atanh: Math.atanh,
};

/** jq's LIBM_DD: the input must be a number. */
function libm(op) {
  return (input) => {
    if (typeof input === 'number') return op(input);
    throw typeError(input, 'number required');
  };
}

Object.entries(ELEMENTARY).forEach(([name, op]) => defineBuiltin({ name, arity: 0, fn: libm(op) }));
