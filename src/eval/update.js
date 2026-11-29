// L29-update: update-assignment `a |= f` (first output of f; empty deletes the path) and `map_values(f)`.

import { evaluate } from '../core/eval.js';
import { defineBuiltin, defineNode, defineSyntax } from '../core/registry.js';
import { isObject, newObject } from '../core/value.js';
import { entriesOf } from './iterate.js';
import { getPath, pathsOf } from './paths.js';
import { deletePaths, setPath } from './setpath.js';

function* evaluateUpdate(node, input, env) {
  let acc = input;
  const toDelete = [];
  for (const path of pathsOf(node.left, input, env)) {
    const cur = getPath(acc, path);
    const iter = evaluate(node.right, cur, env)[Symbol.iterator]();
    const first = iter.next();
    if (first.done) {
      toDelete.push(path);
    } else {
      acc = setPath(acc, path, first.value);
    }
  }
  if (toDelete.length > 0) acc = deletePaths(acc, toDelete);
  yield acc;
}

function* mapValuesBuiltin(input, [f]) {
  const entries = entriesOf(input);
  if (Array.isArray(input)) {
    const out = [];
    for (const [, value] of entries) {
      const first = evaluate(f.node, value, f.env)[Symbol.iterator]().next();
      if (!first.done) out.push(first.value);
    }
    yield out;
    return;
  }
  if (isObject(input)) {
    const out = newObject();
    for (const [key, value] of entries) {
      const first = evaluate(f.node, value, f.env)[Symbol.iterator]().next();
      if (!first.done) out[key] = first.value;
    }
    yield out;
  }
}

defineSyntax('infix', '|=', (p, left, token) => ({ kind: 'Update', left, right: p.parseRight(token) }));
defineNode('Update', evaluateUpdate);
defineBuiltin({ name: 'map_values', arity: 1, gen: mapValuesBuiltin });
