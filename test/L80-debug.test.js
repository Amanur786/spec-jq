// L80-debug: debug, debug(msgs) and stderr pass the input on unchanged and write nothing; debug(msgs) runs msgs
// on the input, discards its outputs, and raises its errors.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('debug and stderr pass the input on unchanged', () => {
  assert.deepEqual(run('debug', 1), [1]);
  assert.deepEqual(run('debug', null), [null]);
  assert.deepEqual(run('debug', 'text'), ['text']);
  assert.deepEqual(run('debug', [1, [2]]), [[1, [2]]]);
  assert.equal(JSON.stringify(run('debug', { a: 1 })), '[{"a":1}]');
  assert.deepEqual(run('stderr', 1), [1]);
  assert.equal(JSON.stringify(run('stderr', { a: [true] })), '[{"a":[true]}]');
  assert.deepEqual(run('debug | . + 1', 1), [2]);
  assert.deepEqual(run('.[] | debug', [1, 2]), [1, 2]);
  assert.deepEqual(run('.[] | stderr', [1, 2]), [1, 2]);
});

test('debug(msgs) runs msgs and passes the input on once', () => {
  assert.deepEqual(run('debug(empty)', 1), [1]);
  assert.deepEqual(run('debug(2, 3)', 1), [1]);
  assert.deepEqual(run('debug(. + 1)', 1), [1]);
  assert.deepEqual(run('debug(.[])', [1, 2]), [[1, 2]]);
  assert.deepEqual(run('. as $x | debug($x)', 5), [5]);
  assert.deepEqual(run('debug(debug)', 1), [1]);
});

test('an error msgs raises is the program error', () => {
  fails('debug(error("x"))', 1, 'x');
  fails('debug((2, error("x")))', 1, 'x');
  fails('debug(if . == 1 then error("one") else . end)', 1, 'one');
  assert.deepEqual(run('debug(if . == 1 then error("one") else . end)', 2), [2]);
  assert.deepEqual(run('try debug(error("x")) catch .', 1), ['x']);
});
