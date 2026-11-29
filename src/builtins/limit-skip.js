// L35-limit-skip: the builtins limit(n; f) and skip(n; f) (DESIGN.md "Leaves"), as jq-1.8.2 defines them in jq
// (src/builtin.jq):
//
//   def limit($n; expr):
//     if $n > 0 then label $out | foreach expr as $item ($n; . - 1; $item, if . <= 0 then break $out else empty end)
//     elif $n == 0 then empty
//     else error("limit doesn't support negative count") end;
//   def skip($n; expr):
//     if $n > 0 then foreach expr as $item ($n; . - 1; if . < 0 then $item else empty end)
//     elif $n == 0 then expr
//     else error("skip doesn't support negative count") end;
//
// `$n` is compared with jq's order and counted down with jq's `-`, whatever its type. So a count that sorts below
// 0 (a negative number, NaN, null, false, true) raises; a string, an array or an object sorts above 0 and raises
// the subtraction's error at the first output of `f`, and none when `f` has no output; and a fraction rounds up for
// limit and down for skip. limit(0; f) never runs `f`, and limit stops `f` right after the output that ends it.
// Each output of `n`, read on the builtin's own input, gives one run.
//
// Both are path expressions: in path mode `f` runs in path mode and its {path, value} pairs are what is counted.

import { JqError } from '../core/errors.js';
import { evaluate, evaluatePaths } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { subtract } from '../eval/additive.js';
import { compare } from '../eval/compare.js';

// The first outputs of `outputs()`, until the count `n` has come down to 0.
function* limited(n, outputs) {
  const order = compare(n, 0);
  if (order < 0) throw new JqError("limit doesn't support negative count");
  if (order === 0) return;
  let count = n;
  for (const output of outputs()) {
    count = subtract(count, 1);
    yield output;
    if (compare(count, 0) <= 0) return;
  }
}

// The outputs of `outputs()` once the count `n` has gone below 0.
function* skipped(n, outputs) {
  const order = compare(n, 0);
  if (order < 0) throw new JqError("skip doesn't support negative count");
  if (order === 0) {
    yield* outputs();
    return;
  }
  let count = n;
  for (const output of outputs()) {
    count = subtract(count, 1);
    if (compare(count, 0) < 0) yield output;
  }
}

// The builtin over `counted` (limited or skipped), in value mode and in path mode.
function forms(counted) {
  return {
    *gen(input, [n, f]) {
      for (const count of evaluate(n.node, input, n.env)) yield* counted(count, () => evaluate(f.node, input, f.env));
    },
    *paths(pv, [n, f]) {
      for (const count of evaluate(n.node, pv.value, n.env)) yield* counted(count, () => evaluatePaths(f.node, pv, f.env));
    },
  };
}

defineBuiltin({ name: 'limit', arity: 2, ...forms(limited) });
defineBuiltin({ name: 'skip', arity: 2, ...forms(skipped) });
