// L17-reduce: `reduce SOURCE as PATTERNS (INIT; UPDATE)` (DESIGN.md "Leaves").

import { evaluate } from '../core/eval.js';
import { bindPatterns } from '../core/patterns.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { BINDING_POWER } from '../core/syntax.js';
import { parseBinder } from './variables.js';

function parseReduce(p) {
  const source = p.parseExpr(BINDING_POWER.as.bp);
  p.expect('as');
  const { patterns, scope } = parseBinder(p);
  p.expect('(');
  const init = p.parseQuery();
  p.expect(';');
  const update = p.withScope(scope, () => p.parseQuery());
  p.expect(')');
  return { kind: 'Reduce', source, patterns, init, update };
}

function* evaluateReduce(node, input, env) {
  let first = true;
  for (const initVal of evaluate(node.init, input, env)) {
    const srcInput = first ? input : null;
    first = false;
    let acc = initVal;
    for (const item of evaluate(node.source, srcInput, env)) {
      for (const nextVal of bindPatterns(node.patterns, item, env, (bound) => {
        const prev = acc;
        acc = null;
        return evaluate(node.update, prev, bound);
      })) {
        acc = nextVal;
      }
    }
    yield acc;
  }
}

defineSyntax('prefix', 'reduce', parseReduce);
defineNode('Reduce', evaluateReduce);
