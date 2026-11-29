// L78-sql: the builtins INDEX/1/2, IN/1/2 and JOIN/2/3/4, written out from jq-1.8.2's src/builtin.jq:
//   def INDEX(stream; idx_expr): reduce stream as $row ({}; .[$row|idx_expr|tostring] = $row);
//   def INDEX(idx_expr): INDEX(.[]; idx_expr);
//   def JOIN($idx; idx_expr): [.[] | [., $idx[idx_expr]]];
//   def JOIN($idx; stream; idx_expr): stream | [., $idx[idx_expr]];
//   def JOIN($idx; stream; idx_expr; join_expr): stream | [., $idx[idx_expr]] | join_expr;
//   def IN(s): any(s == .; .);
//   def IN(src; s): any(src == s; .);
// tostring is f_tostring (a string as it is, else its JSON text). `a == b` runs b outermost and a inside it, and any
// stops at the first true, so nothing after it runs. A `$idx` parameter binds each of its outputs in turn.

import { dump } from '../core/dump.js';
import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { newObject } from '../core/value.js';
import { indexValue } from '../eval/access.js';
import { equals } from '../eval/compare.js';
import { entriesOf } from '../eval/iterate.js';

const run = (arg, input) => evaluate(arg.node, input, arg.env);

function* elements(input) {
  for (const [, value] of entriesOf(input)) yield value;
}

function index(rows, key) {
  const out = newObject();
  for (const row of rows) {
    for (const k of run(key, row)) out[typeof k === 'string' ? k : dump(k)] = row;
  }
  return out;
}

/** Whether some of `values` equals `target`, stopping at the first that does. */
function some(values, target) {
  for (const value of values) if (equals(value, target)) return true;
  return false;
}

/** IN(src; s): each output of `s` in turn, `src` run again under each, stopping at the first match. */
function found(input, src, s) {
  for (const target of run(s, input)) if (some(run(src, input), target)) return true;
  return false;
}

/** `[., $idx[idx_expr]]` on one row. */
function pair(row, idx, key) {
  const out = [row];
  for (const k of run(key, row)) out.push(indexValue(idx, k));
  return out;
}

function* joinStream(input, idxArg, stream, key, join) {
  for (const idx of run(idxArg, input)) {
    for (const row of run(stream, input)) {
      if (join === undefined) yield pair(row, idx, key);
      else yield* run(join, pair(row, idx, key));
    }
  }
}

defineBuiltin({ name: 'INDEX', arity: 1, *gen(input, [key]) { yield index(elements(input), key); } });
defineBuiltin({ name: 'INDEX', arity: 2, *gen(input, [stream, key]) { yield index(run(stream, input), key); } });
defineBuiltin({ name: 'IN', arity: 1, *gen(input, [s]) { yield some(run(s, input), input); } });
defineBuiltin({ name: 'IN', arity: 2, *gen(input, [src, s]) { yield found(input, src, s); } });
defineBuiltin({
  name: 'JOIN',
  arity: 2,
  *gen(input, [idxArg, key]) {
    for (const idx of run(idxArg, input)) yield [...elements(input)].map((row) => pair(row, idx, key));
  },
});
defineBuiltin({ name: 'JOIN', arity: 3, gen: (input, [idx, stream, key]) => joinStream(input, idx, stream, key) });
defineBuiltin({ name: 'JOIN', arity: 4, gen: (input, args) => joinStream(input, ...args) });
