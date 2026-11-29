import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];

test('finds values and returns the insertion point as -1 - i', () => {
  assert.deepEqual(run('bsearch(0,1,2,3,4)', [1, 2, 3]), [-1, 0, 1, 2, -4]);
  assert.deepEqual(run('bsearch(2)', []), [-1]);
  assert.deepEqual(run('bsearch(1,2,3)', [1, 1, 2, 2, 2, 3]), [1, 3, 5]);
});

test('uses jq order across types', () => {
  assert.deepEqual(run('bsearch(null,true,false,3,[1],{a:1},"x")', [1, 2, 3]), [-1, -1, -1, 2, -4, -4, -4]);
  assert.deepEqual(run('bsearch("a","b","c")', ['a', 'b']), [0, 1, -3]);
  assert.deepEqual(run('bsearch({a:2},{a:1})', [{ a: 1 }, { a: 2 }]), [1, 0]);
});

test('rejects a non-array input with jq message', () => {
  assert.throws(() => run('bsearch(1)', 'aa'), (e) => e.name === 'JqError' && e.value === 'string ("aa") cannot be searched from');
  assert.throws(() => run('bsearch(1)', null), (e) => e.name === 'JqError' && e.value === 'null (null) cannot be searched from');
  assert.throws(() => run('bsearch(1)', 1), (e) => e.name === 'JqError' && e.value === 'number (1) cannot be searched from');
  assert.deepEqual(run('try bsearch(1) catch .', { a: 1 }), ['object ({"a":1}) cannot be searched from']);
});

test('argument errors happen before the search', () => {
  assert.deepEqual(run('try bsearch(error("arg")) catch .', null), ['arg']);
  assert.deepEqual(run('try bsearch(1,error("arg")) catch .', [1]), [0, 'arg']);
});
