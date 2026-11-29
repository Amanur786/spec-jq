// L15-try: `try E`, `try E catch H`, the postfix `?`, and the builtins `error` and `error(msg)` (DESIGN.md "Leaves"),
// after jq-1.8.2's gen_try (src/compile.c) and its TRY_BEGIN / TRY_END opcodes (src/execute.c), MIT licence. `try E`
// yields E's outputs until E raises, then stops; with `catch H` it then runs H on the error's value. Only E's own
// errors are caught: an error raised by what consumes an output, or by H, passes through, and so does a `break`
// (not a JqError). `try` and `catch` each take one term with its suffixes (`p.parsePostfix()`); a postfix `?` that no
// index, slice or `[]` took is a Try with no handler.

import { JqError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { defineBuiltin, defineNode, defineSyntax } from '../core/registry.js';

function parseTry(p) {
  const body = p.parsePostfix();
  const handler = p.accept('catch') ? p.parsePostfix() : null;
  return { kind: 'Try', body, handler };
}

function* evaluateTry(node, input, env) {
  const outputs = evaluate(node.body, input, env)[Symbol.iterator]();
  for (;;) {
    let step;
    try {
      step = outputs.next();
    } catch (err) {
      if (!(err instanceof JqError)) throw err;
      if (node.handler !== null) yield* evaluate(node.handler, err.value, env);
      return;
    }
    if (step.done) return;
    yield step.value;
  }
}

defineSyntax('prefix', 'try', parseTry);
defineSyntax('postfix', '?', (_p, left) => ({ kind: 'Try', body: left, handler: null }));
defineNode('Try', evaluateTry);
defineBuiltin({
  name: 'error',
  arity: 0,
  fn: (input) => {
    throw new JqError(input);
  },
});
defineBuiltin({
  name: 'error',
  arity: 1,
  fn: (_input, message) => {
    throw new JqError(message);
  },
});
