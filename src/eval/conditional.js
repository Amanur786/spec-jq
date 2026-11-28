import { evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { truthy } from '../core/value.js';

function parseClause(p) {
  const cond = p.parseQuery();
  p.expect('then');
  const then = p.parseQuery();
  const otherwise = p.accept('elif') ? parseClause(p) : p.accept('else') ? p.parseQuery() : null;
  return { kind: 'If', cond, then, else: otherwise };
}

function parseIf(p) {
  const node = parseClause(p);
  p.expect('end');
  return node;
}

function* evaluateIf(node, input, env) {
  for (const value of evaluate(node.cond, input, env)) {
    const branch = truthy(value) ? node.then : node.else;
    if (branch === null) yield input;
    else yield* evaluate(branch, input, env);
  }
}

defineSyntax('prefix', 'if', parseIf);
defineNode('If', evaluateIf);
