// The evaluator's calling convention (DESIGN.md "Evaluation"), the one place it lives:
//
//   evaluate(node, input, env)       the outputs of `node` on `input`: an iterable of jq values, produced lazily, in
//                                    jq's order; a runtime error is a thrown JqError after the outputs before it
//   evaluatePaths(node, pv, env)     path mode: `pv` is {path, value} (path an array of keys, or null for a value that
//                                    is no path of the input); the outputs are such pairs. A node kind with no
//                                    registered path evaluator follows jq's identity rule: each output keeps the
//                                    input's path when it is identical to the input's value, else it is no path
//   argCombos(args, input, env)      the argument tuples of a builtin that takes values (jq's C-coded builtins): every
//                                    combination of the arguments' outputs, the FIRST argument varying fastest
//
// and the one node kind every operator shares, Binary ({op, left, right}): the right side's outputs outermost, the
// left side's innermost, so [(1,2) + (10,20)] is [11,12,21,22], each pair handed to the operator's function.

import { defineNode, nodeOf, operatorOf, pathsOf } from './registry.js';
import { identical } from './value.js';

/** The outputs of `node` on `input` in `env`. */
export function evaluate(node, input, env) {
  const run = nodeOf(node.kind);
  if (run === undefined) throw new Error(`spec-jq: no evaluator for ${node.kind}`);
  return run(node, input, env);
}

/** The outputs of `node` in path mode on `pv`, {path, value}. */
export function* evaluatePaths(node, pv, env) {
  const run = pathsOf(node.kind);
  if (run !== undefined) {
    yield* run(node, pv, env);
    return;
  }
  for (const value of evaluate(node, pv.value, env)) {
    yield { path: identical(value, pv.value) ? pv.path : null, value };
  }
}

/** Every tuple of the outputs of the nodes `args` on `input`, the first argument varying fastest. */
export function* argCombos(args, input, env) {
  if (args.length === 0) {
    yield [];
    return;
  }
  const last = args.length - 1;
  for (const value of evaluate(args[last], input, env)) {
    for (const head of argCombos(args.slice(0, last), input, env)) yield [...head, value];
  }
}

function* evaluateBinary(node, input, env) {
  const op = operatorOf(node.op);
  if (op === undefined) throw new Error(`spec-jq: no operator ${node.op}`);
  for (const right of evaluate(node.right, input, env)) {
    for (const left of evaluate(node.left, input, env)) yield op(left, right);
  }
}

defineNode('Binary', evaluateBinary);
