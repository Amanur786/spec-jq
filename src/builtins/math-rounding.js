// L64-math-rounding: floor, ceil, round, trunc, rint, nearbyint, fabs, sqrt, cbrt and abs (DESIGN.md "Leaves";
// jq-1.8.2's libm builtins, which need a number, and `def abs: if . < 0 then - . else . end`, which passes anything
// above the numbers on and negates null and the booleans, raising jq's "cannot be negated"). round halves away from
// zero; rint and nearbyint halve to even.

import { defineBuiltin } from '../core/registry.js';
import { typeError } from '../core/messages.js';

function halfEven(x) {
  if (!Number.isFinite(x)) return x;
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

function halfAway(x) {
  if (!Number.isFinite(x)) return x;
  return x < 0 ? -Math.round(-x) : Math.round(x);
}

const FUNCTIONS = {
  floor: Math.floor,
  ceil: Math.ceil,
  round: halfAway,
  trunc: Math.trunc,
  rint: halfEven,
  nearbyint: halfEven,
  fabs: Math.abs,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
};

function need(value) {
  if (typeof value !== 'number') throw typeError(value, 'number required');
  return value;
}

Object.entries(FUNCTIONS).forEach(([name, f]) => defineBuiltin({ name, arity: 0, fn: (x) => f(need(x)) }));

function abs(value) {
  if (typeof value === 'number') return value < 0 || Number.isNaN(value) ? -value : value;
  if (value === null || typeof value === 'boolean') throw typeError(value, 'cannot be negated');
  return value;
}

defineBuiltin({ name: 'abs', arity: 0, fn: abs });
