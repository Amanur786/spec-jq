// L07-iterate: iteration, `.[]` over arrays and objects. Its row is in DESIGN.md "Leaves". The seed's stub:
// everything it registers and exports throws this leaf's not-implemented JqError; the leaf's pull request replaces
// it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L07-iterate';
const stub = () => notImplemented(LEAF);

defineSyntax('postfix', '[]', stub);
defineNode('Iterate', stub);

// entriesOf(value): the [key, value] pairs `.[]` walks, in order (an array's keys are its indices); jq's error for a
// value that cannot be iterated.
export function entriesOf() {
  return notImplemented(LEAF);
}
