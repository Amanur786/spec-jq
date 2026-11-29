// L82-literal-negation: unary `-`, `length` and `abs` of a literal keep it a literal (DESIGN.md "The other wave-4
// leaves"). `-` is decimal negation, 0 - x with the zero at x's exponent (jv_number_negate): the sign flips, and a
// zero comes out positive, so the literal `-0` is `0` and `-0.0` is `0.0`. `length` is the decimal absolute value
// (jv_number_abs). `abs` is src/builtin.jq's `if . < 0 then - . else . end`, so a literal -0 stays `-0`. Anything that
// is no literal goes to the entry this refines (L18's length, L64's abs); a non-literal number is negated as a double.

import { carried, evaluate } from '../core/eval.js';
import { carryInput, isLiteral } from '../core/literal.js';
import { refine } from '../core/registry.js';
import { negate } from '../eval/additive.js';
import { literalOf, parseDecimal } from './literal-text.js';

function withSign(literal, sign) {
  const decimal = parseDecimal(literal.text);
  return literalOf({ ...decimal, sign: decimal.digits === '0' && sign < 0 ? 1 : sign });
}

const negated = (literal) => withSign(literal, literal.text.startsWith('-') ? 1 : -1);
const absolute = (literal) => withSign(literal, 1);

// A number that is no literal is a double, which jq negates as one: `-(0 + 0)` is -0. L09's negate, which turns every
// zero into 0 for the literals of waves 1 to 3, still answers what is no number, with its message.
function negateValue(value) {
  if (isLiteral(value)) return negated(value);
  return typeof value === 'number' ? -value : negate(value);
}

function* evaluateNegate(node, input, env) {
  for (const value of evaluate(carried(node.operand), input, env)) yield negateValue(value);
}

// A builtin of arity 0 that answers a literal itself and hands anything else to the entry it wraps.
function literalFirst(answer) {
  return (builtin) => ({ ...builtin, fn: (input) => (isLiteral(input) ? answer(input) : builtin.fn(input)) });
}

carryInput('Negate');
refine('node', 'Negate', () => evaluateNegate);
refine('builtin', 'length/0', literalFirst(absolute));
// `. < 0` compares two literals as decimals: a literal is below zero when its sign is minus and it is no zero.
const belowZero = (literal) => literal.text.startsWith('-') && parseDecimal(literal.text).digits !== '0';
refine('builtin', 'abs/0', literalFirst((literal) => (belowZero(literal) ? negated(literal) : literal)));
