import assert from 'node:assert/strict';
import test from 'node:test';
import { JqError, jq } from '../src/index.js';
import { fromJS } from '../src/core/value.js';

function run(filter, input) {
  const outputs = [];
  try {
    for (const value of jq(filter, input)) outputs.push(value);
    return { outputs };
  } catch (err) {
    if (err instanceof JqError) return { outputs, error: err.value };
    throw err;
  }
}

test('capture/1 and capture/2', () => {
  assert.deepEqual(run('capture("(?<a>[a-z]+)-(?<n>[0-9]+)")', 'abc-123'), {
    outputs: [fromJS({ a: 'abc', n: '123' })],
  });
  assert.deepEqual(run('capture("(?<a>[a-z]+)-(?<n>[0-9]+)"; "g")', 'a-1 b-2'), {
    outputs: [fromJS({ a: 'a', n: '1' }), fromJS({ a: 'b', n: '2' })],
  });
  assert.deepEqual(run('capture(["(?<a>[a-z]+)", "i"])', 'ABC'), { outputs: [fromJS({ a: 'ABC' })] });
  assert.deepEqual(run('capture("(?<x>a)|(?<x>b)"; "g")', 'ab'), {
    outputs: [fromJS({ x: null }), fromJS({ x: 'b' })],
  });
  assert.deepEqual(run('capture("a")', 'abc'), { outputs: [fromJS({})] });
  assert.deepEqual(run('capture("z")', 'abc'), { outputs: [] });
  assert.deepEqual(run('capture([])', 'abc'), { outputs: [], error: 'array not a string or array' });
});

test('scan/1 and scan/2', () => {
  assert.deepEqual(run('scan("a")', 'ababa'), { outputs: ['a', 'a', 'a'] });
  assert.deepEqual(run('scan("a"; "i")', 'AbA'), { outputs: ['A', 'A'] });
  assert.deepEqual(run('scan("(a)(b)?")', 'aab'), { outputs: [['a', null], ['a', 'b']] });
  assert.deepEqual(run('scan("(?<x>a)")', 'aba'), { outputs: [['a'], ['a']] });
  assert.deepEqual(run('scan("a*"; "n")', 'ab'), { outputs: ['a'] });
  assert.deepEqual(run('scan("a"; "z")', 'aba'), { outputs: [], error: 'gz is not a valid modifier string' });
  assert.deepEqual(run('scan("a"; 123)', 999), {
    outputs: [],
    error: 'string ("g") and number (123) cannot be added',
  });
});
