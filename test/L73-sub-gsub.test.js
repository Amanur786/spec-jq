import assert from 'node:assert/strict';
import test from 'node:test';
import { JqError, jq } from '../src/index.js';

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

test('sub and gsub: captures, stream zipping, Unicode and errors', () => {
  assert.deepEqual(run('sub("a"; "X")', 'aba'), { outputs: ['Xba'] });
  assert.deepEqual(run('gsub("a"; "X")', 'aba'), { outputs: ['XbX'] });
  assert.deepEqual(run('sub("a"; "X"; "gi")', 'ABA'), { outputs: ['XBX'] });
  assert.deepEqual(run('gsub("(?<k>[a-z]+)"; "[\\(.k)]")', 'foo bar'), { outputs: ['[foo] [bar]'] });
  assert.deepEqual(run('gsub("a|b"; "X", "Y")', 'ab'), { outputs: ['XX', 'YY'] });
  assert.deepEqual(run('gsub("(?<k>[a-z])(?<n>[0-9])"; if .k == "a" then "X", "Y" else "Z" end)', 'a1 b2'), {
    outputs: ['X Z', 'Y'],
  });
  assert.deepEqual(run('gsub("a"; empty)', 'aba'), { outputs: ['aba'] });
  assert.deepEqual(run('gsub("a"; null)', 'aba'), { outputs: ['b'] });
  assert.deepEqual(run('gsub("(?<c>😀)"; "[\\(.c)]")', 'a😀b😀c'), { outputs: ['a[😀]b[😀]c'] });
  assert.deepEqual(run('sub("a"; 123)', 'xay'), {
    outputs: [],
    error: 'string ("x") and number (123) cannot be added',
  });
  assert.deepEqual(run('gsub("a"; "X"; "z")', 'abc'), { outputs: [], error: 'zg is not a valid modifier string' });
  assert.deepEqual(run('gsub("a"; "X"; 123)', 999), {
    outputs: [],
    error: 'number (123) and string ("g") cannot be added',
  });
});
