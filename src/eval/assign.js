// L30-assign: plain assignment `a = b`, one whole new value for each output of `b`.

import { evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { pathsOf } from './paths.js';
import { setPath } from './setpath.js';

function* evaluateAssign(node, input, env) {
  for (const value of evaluate(node.right, input, env)) {
    let acc = input;
    for (const path of pathsOf(node.left, input, env)) {
      acc = setPath(acc, path, value);
    }
    yield acc;
  }
}

defineSyntax('infix', '=', (p, left, token) => ({ kind: 'Assign', left, right: p.parseRight(token) }));
defineNode('Assign', evaluateAssign);
