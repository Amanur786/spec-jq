// L23-label-break: `label $name | Q` and `break $name` (DESIGN.md "Leaves", "Errors", "Environments").
// `label` is a statement (like `def`): it reads a binding, `|`, and the whole query after it, parsed with the
// label in scope. `break` is a prefix: it reads a binding and needs an enclosing label of that name at parse
// time, else the program does not compile — except inside a def body the program never reaches, where the
// failure is deferred like an unbound `$name` (L16-def: the compile-time variable `*unresolved` is an array
// there, and the message is pushed to it instead of failing).
//
// At run time a label binds its name to a fresh id (a Symbol, one per evaluation of the label) and yields its
// body's outputs lazily; a `break` throws Break(id of the label its env names), which travels up through
// pipes, calls, reduce, foreach, map and try (Break is no Error, so no try catches it) to the label whose id
// it carries, and that label ends, keeping the outputs already yielded. Because a def's body and a filter
// argument keep the env they were made in, a break names the label that lexically encloses it, and an inner
// label of the same name shadows the outer one for the breaks parsed inside it.

import { Break } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const MARK = true;

function parseLabel(p) {
  const name = p.expect('binding').value;
  p.expect('|');
  const body = p.withScope(p.scope.withLabel(name, MARK), () => p.parseQuery());
  return { kind: 'Label', name, body };
}

function parseBreak(p) {
  const name = p.expect('binding').value;
  if (p.scope.getLabel(name) === undefined) {
    const message = `$*label-${name} is not defined`;
    const sink = p.scope.getVar('*unresolved');
    if (!Array.isArray(sink)) p.fail(message);
    sink.push(message);
  }
  return { kind: 'Break', name };
}

function* evaluateLabel(node, input, env) {
  const id = Symbol('label');
  try {
    yield* evaluate(node.body, input, env.withLabel(node.name, id));
  } catch (err) {
    if (!(err instanceof Break) || err.label !== id) throw err;
  }
}

function evaluateBreak(node, _input, env) {
  throw new Break(env.getLabel(node.name));
}

defineSyntax('statement', 'label', parseLabel);
defineSyntax('prefix', 'break', parseBreak);
defineNode('Label', evaluateLabel);
defineNode('Break', evaluateBreak);
