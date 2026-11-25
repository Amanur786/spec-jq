// The public API (leaf L01-api, DESIGN.md "The public API"). jq(filter, input) returns an iterator of the outputs of
// the jq program `filter` on the JSON value `input`, each output a plain JSON value; the outputs before a runtime
// error are yielded before it throws. A program that does not compile throws a JqCompileError, at the call or at the
// first next(); a runtime error throws a JqError whose `value` is what jq's `try F catch .` would see. The seed's
// stub: jq throws L01-api's not-implemented JqError, and L01-api's pull request replaces this file whole.

import './modules.js';
import './compile.js';
import { notImplemented } from './core/errors.js';

export { JqCompileError, JqError } from './core/errors.js';

const LEAF = 'L01-api';

// jq(filter, input): an iterator of the outputs of `filter` on `input`.
export function jq() {
  return notImplemented(LEAF);
}
