// L69-math-bessel: j0, j1, y0, y1, jn(n; x), and yn(n; x).

import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { j0, j1, y0, y1 } from './math-bessel/base.js';
import { jn, yn } from './math-bessel/integer-order.js';

function number(value) {
  if (typeof value !== 'number') throw typeError(value, 'number required');
  return value;
}

function intOrder(value) {
  const order = Math.trunc(number(value));
  // The jq reference binary converts the double to a signed C int on x86-64.
  return order >= -0x80000000 && order <= 0x7fffffff ? order : -0x80000000;
}

for (const [name, operation] of Object.entries({ j0, j1, y0, y1 })) {
  defineBuiltin({ name, arity: 0, fn: (input) => operation(number(input)) });
}
for (const [name, operation] of Object.entries({ jn, yn })) {
  defineBuiltin({ name, arity: 2, fn: (_input, order, x) => operation(intOrder(order), number(x)) });
}
