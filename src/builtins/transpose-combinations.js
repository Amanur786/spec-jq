import { dumpTrunc } from '../core/dump.js';
import { Env } from '../core/env.js';
import { JqError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { identical } from '../core/value.js';
import { indexValue } from '../eval/access.js';
import { entriesOf } from '../eval/iterate.js';

const lengthCall = { kind: 'Call', name: 'length', args: [] };
const builtinEnv = Env.empty();
// jq reuses these distinct empty array constants, which path mode can observe.
const emptyTranspose = Object.freeze([]);
const emptyCombination = Object.freeze([]);

function jqLength(input) {
  const [length] = evaluate(lengthCall, input, builtinEnv);
  return length;
}

function transpose(input, hasPath = true) {
  const rows = [];
  let width = null;
  // jq computes map(length) before it indexes any row. NaN sorts below other numbers.
  for (const [, row] of entriesOf(input)) {
    const length = jqLength(row);
    if (width === null || Number.isNaN(width) || length > width) width = length;
    rows.push(row);
  }

  const result = [];
  for (let column = 0; !(column >= (width ?? 0)); column += 1) {
    if (!hasPath) {
      throw new JqError(`Invalid path expression near attempt to iterate through ${dumpTrunc(input)}`);
    }
    result.push(rows.map((row) => indexValue(row, column)));
  }
  return result.length === 0 ? emptyTranspose : result;
}

function* transposePaths(pv) {
  const value = transpose(pv.value, pv.path !== null);
  yield { path: identical(value, pv.value) ? pv.path : null, value };
}

function choicesOf(input) {
  if (Array.isArray(input)) return input;
  return Array.from(entriesOf(input), ([, value]) => value);
}

function* product(width, choicesAt) {
  const indexes = Array(width).fill(0);
  while (true) {
    yield indexes.map((choice, row) => choicesAt(row)[choice]);

    // The last row varies fastest. Carry to the previous row when it runs out.
    let row = width - 1;
    for (; row >= 0; row -= 1) {
      indexes[row] += 1;
      if (indexes[row] < choicesAt(row).length) break;
      indexes[row] = 0;
    }
    if (row < 0) return;
  }
}

function* combinations(input) {
  const size = jqLength(input);
  if (size === 0) {
    yield emptyCombination;
    return;
  }

  const choices = [];
  // jq only inspects a row if all preceding rows had a choice.
  let row = 0;
  do {
    const values = choicesOf(indexValue(input, row));
    if (values.length === 0) return;
    choices.push(values);
    row += 1;
  } while (row < size);

  yield* product(choices.length, (rowIndex) => choices[rowIndex]);
}

function* repeatedCombinations(input, [countFilter]) {
  let width = 0;
  // jq collects the entire range stream before taking its Cartesian product.
  for (const end of evaluate(countFilter.node, input, countFilter.env)) {
    if (typeof end !== 'number') throw new JqError('Range bounds must be numeric');
    for (let index = 0; !(index >= end); index += 1) width += 1;
  }

  if (width === 0) {
    yield emptyCombination;
    return;
  }
  const choices = choicesOf(input);
  if (choices.length !== 0) yield* product(width, () => choices);
}

defineBuiltin({ name: 'transpose', arity: 0, fn: transpose, paths: transposePaths });
defineBuiltin({ name: 'combinations', arity: 0, gen: combinations });
defineBuiltin({ name: 'combinations', arity: 1, gen: repeatedCombinations });
