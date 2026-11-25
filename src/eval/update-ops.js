// L31-update-ops: arithmetic update-assignment `+=`, `-=`, `*=`, `/=`, `%=` and `//=`. Its row is in DESIGN.md
// "Leaves". The seed's stub: everything it registers throws this leaf's not-implemented JqError; the leaf's pull
// request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const LEAF = 'L31-update-ops';
const stub = () => notImplemented(LEAF);

defineSyntax('infix', '+=', stub);
defineSyntax('infix', '-=', stub);
defineSyntax('infix', '*=', stub);
defineSyntax('infix', '/=', stub);
defineSyntax('infix', '%=', stub);
defineSyntax('infix', '//=', stub);
defineNode('UpdateOp', stub);
