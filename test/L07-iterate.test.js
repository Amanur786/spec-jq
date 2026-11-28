// L07-iterate: `.[]` and `.[]?` over arrays and objects, and jq's message for a value that cannot be iterated.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';
import { entriesOf } from '../src/eval/iterate.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('iterates arrays and objects', () => {
  assert.deepEqual(run('.[]', [1, 2, 3]), [1, 2, 3]);
  assert.deepEqual(run('.[]', { a: 1, b: [2] }), [1, [2]]);
  assert.deepEqual(run('.[][]', [[1, 2], [], [3]]), [1, 2, 3]);
  assert.deepEqual(run('.[]', []), []);
  assert.deepEqual(entriesOf(['x', 'y']), [[0, 'x'], [1, 'y']]);
});

test('errors, and the optional form', () => {
  fails('.[]', null, 'Cannot iterate over null (null)');
  fails('.[]', 1, 'Cannot iterate over number (1)');
  fails('.[]', true, 'Cannot iterate over boolean (true)');
  fails('.[]', 'abcdefghijklmnopqrstuvwxyz0123456789', 'Cannot iterate over string ("abcdefghijklmnopqrstuvwx...")');
  assert.deepEqual(run('.[]?', 1), []);
  assert.deepEqual(run('.[]?', [4]), [4]);
  assert.deepEqual(run('.[][]?', [1, [2], 'x']), [2]);
  fails('.[][]', [1], 'Cannot iterate over number (1)');
});
