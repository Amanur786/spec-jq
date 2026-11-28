import { evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { truthy } from '../core/value.js';

function parseLogic(p, left, token) {
  const kind = token.value === 'and' ? 'And' : 'Or';
  return { kind, left, right: p.parseRight(token) };
}

function* evaluateLogic(node, input, env) {
  const shortCircuit = node.kind === 'Or';
  for (const left of evaluate(node.left, input, env)) {
    if (truthy(left) === shortCircuit) {
      yield shortCircuit;
    } else {
      for (const right of evaluate(node.right, input, env)) yield truthy(right);
    }
  }
}

defineSyntax('infix', 'and', parseLogic);
defineSyntax('infix', 'or', parseLogic);
defineNode('And', evaluateLogic);
defineNode('Or', evaluateLogic);
