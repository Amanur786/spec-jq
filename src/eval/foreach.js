// L22-foreach: `foreach SOURCE as $x (INIT; UPDATE)` and `foreach SOURCE as $x (INIT; UPDATE; EXTRACT)`
// (DESIGN.md "Leaves"). The evaluator threads the state like the landed L17-reduce does, with the differences
// jq-1.8.2 shows between the two: each output of INIT is a starting state and SOURCE runs on the program's input
// for every one of them (a reduce runs its SOURCE on null after the first), and every output of UPDATE becomes the
// new state and is emitted (two-part form) or passed to EXTRACT (three-part form), instead of only the last state
// surviving. An UPDATE with no output emits nothing and leaves the state null for the next item. EXTRACT runs on
// each new state with `$x` still bound, never on the initial state, so a SOURCE with no items yields nothing.
// `$x` is not in scope in INIT.

import { evaluate } from '../core/eval.js';
import { bindPatterns } from '../core/patterns.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { BINDING_POWER } from '../core/syntax.js';
import { parseBinder } from './variables.js';

// The parenthesised parts after the source: INIT runs in the caller's scope (`$x` is not bound there yet), while
// UPDATE and the optional EXTRACT run under the binder's scope, collected into one list so the two-part form is
// just the list with one entry.
function parseForeach(p) {
  const srcQ = p.parseExpr(BINDING_POWER.as.bp);
  p.expect('as');
  const { patterns: pats, scope: sc } = parseBinder(p);
  p.expect('(');
  const ini = p.parseQuery();
  p.expect(';');
  const tail = [p.withScope(sc, () => p.parseQuery())];
  if (p.accept(';')) tail.push(p.withScope(sc, () => p.parseQuery()));
  p.expect(')');
  return { kind: 'Foreach', source: srcQ, patterns: pats, init: ini, update: tail[0], extract: tail[1] ?? null };
}

function* evaluateForeach(node, input, env) {
  for (const initVal of evaluate(node.init, input, env)) {
    let state = initVal;
    for (const item of evaluate(node.source, input, env)) {
      yield* bindPatterns(node.patterns, item, env, function* (bound) {
        const prev = state;
        state = null;
        for (const next of evaluate(node.update, prev, bound)) {
          state = next;
          if (node.extract === null) yield state;
          else yield* evaluate(node.extract, state, bound);
        }
      });
    }
  }
}

defineSyntax('prefix', 'foreach', parseForeach);
defineNode('Foreach', evaluateForeach);
