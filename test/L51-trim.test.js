// L51-trim: trim, ltrim and rtrim, over jq's whitespace set, and jq's message for a non-string input.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('trims ASCII and Unicode whitespace from both ends', () => {
  assert.deepEqual(run('trim', '  abc  '), ['abc']);
  assert.deepEqual(run('trim', ' \n\t\r\f\u000b'), ['']);
  assert.deepEqual(run('trim', ''), ['']);
  assert.deepEqual(run('trim', '\u0085\u00a0\u1680\u2000\u2028\u2029\u202f\u205f\u3000abc\u3000'), ['abc']);
  assert.deepEqual(run('trim', '\ufeffabc\ufeff'), ['\ufeffabc\ufeff']);
  assert.deepEqual(run('trim', 'a b'), ['a b']);
  assert.deepEqual(run('ltrim', '  abc  '), ['abc  ']);
  assert.deepEqual(run('rtrim', '  abc  '), ['  abc']);
});

test('errors on a non-string input', () => {
  fails('trim', 123, 'trim input must be a string');
  fails('ltrim', null, 'trim input must be a string');
  fails('rtrim', [1], 'trim input must be a string');
  assert.deepEqual(run('try trim catch .', 123), ['trim input must be a string']);
});
