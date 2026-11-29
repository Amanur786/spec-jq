// L31-update-ops: compound update-assignments `+=`, `-=`, `*=`, `/=`, `%=`, `//=`.

import { evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { truthy } from '../core/value.js';
import { add, subtract } from './additive.js';
import { divide, modulo, multiply } from './multiplicative.js';
import { getPath, pathsOf } from './paths.js';
import { setPath } from './setpath.js';

const OPS = {
  '+=': add,
  '-=': subtract,
  '*=': multiply,
  '/=': divide,
  '%=': modulo,
  '//=': (lhs, rhs) => (truthy(lhs) ? lhs : rhs),
};

function* evaluateUpdateOp(node, input, env) {
  const combine = OPS[node.op];
  for (const rhs of evaluate(node.right, input, env)) {
    let acc = input;
    for (const path of pathsOf(node.left, input, env)) {
      acc = setPath(acc, path, combine(getPath(acc, path), rhs));
    }
    yield acc;
  }
}

for (const op of Object.keys(OPS)) {
  defineSyntax('infix', op, (p, left, token) => ({
    kind: 'UpdateOp',
    op: token.value,
    left,
    right: p.parseRight(token),
  }));
}
defineNode('UpdateOp', evaluateUpdateOp);
