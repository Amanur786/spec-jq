// The shapes of jq's own type-error messages (jq-1.8.2 src/builtin.c type_error and type_error2), so every leaf
// words them alike: `<type> (<value>) <message>` and `<type> (<value>) and <type> (<value>) <message>`, each value
// quoted as dumpTrunc writes it. Each returns the JqError for its caller to throw. A message of another shape is
// built where it is raised, from typeOf and dumpTrunc, to the letter of jq's source.

import { JqError } from './errors.js';
import { dumpTrunc } from './dump.js';
import { typeOf } from './value.js';

/** `<type> (<value>)`: how jq names one value in a message. */
export function describe(value) {
  return `${typeOf(value)} (${dumpTrunc(value)})`;
}

/** jq's type_error: e.g. typeError(1, 'has no keys') is "number (1) has no keys". */
export function typeError(value, message) {
  return new JqError(`${describe(value)} ${message}`);
}

/** jq's type_error2: e.g. typeError2({}, 1, 'cannot be added') is "object ({}) and number (1) cannot be added". */
export function typeError2(a, b, message) {
  return new JqError(`${describe(a)} and ${describe(b)} ${message}`);
}
