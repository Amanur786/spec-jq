// L57-formats: `@name`, `@name "..."`, format(f), and the formats @text, @json, @html, @uri and @urid. Every expected
// value is what jq-1.8.2 answers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';
import { applyFormat } from '../src/eval/formats.js';

const run = (filter, input) => [...jq(filter, input)];
const gives = (filter, input, ...outputs) => assert.deepEqual(run(filter, input), outputs);
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);
const refuses = (filter) => assert.throws(() => run(filter, null), (e) => e.name === 'JqCompileError');

test('@text and @json', () => {
  gives('.[]|@text', [null, true, 1.5, 'a"', [1, 'x'], { a: 1 }], 'null', 'true', '1.5', 'a"', '[1,"x"]', '{"a":1}');
  gives('.[]|@json', [null, false, -1, [1, 'x'], { a: [] }], 'null', 'false', '-1', '[1,"x"]', '{"a":[]}');
  gives('@json', 'a"\\\u0001\u007f\n/日😀', '"a\\"\\\\\\u0001\\u007f\\n/日😀"');
  gives('(1e17,1e-5)+0|@text,@json', null, '1e+17', '1e+17', '1e-05', '1e-05');
});

test('@html', () => {
  gives('@html', '&<>\'"/`=', '&amp;&lt;&gt;&apos;&quot;/`=');
  gives('@html', '&amp;&lt;', '&amp;amp;&amp;lt;');
  gives('@html', '日本😀\u007f\0', '日本😀\u007f\\0');
  gives('.[]|@html', [null, 1, [1, '<'], { a: '\0' }], 'null', '1', '[1,&quot;&lt;&quot;]', '{&quot;a&quot;:&quot;\\u0000&quot;}');
});

test('@uri', () => {
  gives('@uri', 'azAZ09-_.~', 'azAZ09-_.~');
  gives('@uri', " !\"#$%&'()*+,/:;<=>?@[\\]^`{|}", '%20%21%22%23%24%25%26%27%28%29%2A%2B%2C%2F%3A%3B%3C%3D%3E%3F%40%5B%5C%5D%5E%60%7B%7C%7D');
  gives('@uri', 'μ日😀\0\u007f', '%CE%BC%E6%97%A5%F0%9F%98%80%00%7F');
  gives('.[]|@uri', [null, [1, 'a b']], 'null', '%5B1%2C%22a%20b%22%5D');
});

test('@urid decodes', () => {
  gives('.[]|@urid', ['%CE%BC', '%ce%bc', 'a+b%2B', '%00', 'é%41', '%EF%BB%BFa', 'a\0b'], 'μ', 'μ', 'a+b+', '\0', 'éA', '\ufeffa', 'a\0b');
  gives('.[]|@urid', [null, [1, '%41'], { a: '%22' }], 'null', '[1,"A"]', '{"a":"""}');
  gives('@uri|@urid', '日本 "\\%41\n😀!', '日本 "\\%41\n😀!');
});

test('@urid refuses malformed sequences and bytes that are no UTF-8', () => {
  const malformed = ['%ZZ', '%', 'a%', '%4', '%%41', '%+1', '%C3', '%C3A', '%C3é', '%E6%97', '%80', '%ff%fe'];
  const notUtf8 = ['%C0%80', '%E0%80%80', '%ED%A0%80', '%F4%90%80%80', '%F8%88%80%80%80'];
  for (const text of [...malformed, ...notUtf8]) fails('@urid', text, `string ("${text}") is not a valid uri encoding`);
  fails('@urid', [1, '%ZZ'], 'string ("[1,\\"%ZZ\\"]") is not a valid uri encoding');
  fails('@urid', 'abcdefghijklmnopqrstuvwxyz%ZZ', 'string ("abcdefghijklmnopqrstuvwx...") is not a valid uri encoding');
});

test('a format before a string formats its interpolations alone', () => {
  gives('@html "<b>\\(.)</b>"', '<x>', '<b>&lt;x&gt;</b>');
  gives('@uri "a b?\\(.)&\\(1)"', 'c d', 'a b?c%20d&1');
  gives('@json "x\\(1,2)y\\("a","b")"', null, 'x1y"a"', 'x2y"a"', 'x1y"b"', 'x2y"b"');
  gives('@html "<b>", @text "", @foo "abc"', null, '<b>', '', 'abc');
  gives('@json "n\\(@html "<\\(.)>")"', '<', 'n"<&lt;>"');
  gives('@json "a\\("b\\(1)")"', null, 'a"b1"');
  gives('@text # a comment\n "t\\(.)"', 'q', 'tq');
  gives('@json "\\(empty)"', null);
  refuses('@text @json');
  refuses('@json "a" "b"');
  refuses('@json "\\()"');
});

test('format(f)', () => {
  gives('format("json","text","html")', '<a>', '"<a>"', '<a>', '&lt;a&gt;');
  gives('format(empty)', 1);
  gives('format("json\\u0000x")', 'a', '"a"');
  fails('format(error("z"))', 1, 'z');
  refuses('format');
  assert.equal(applyFormat('uri', 'a b'), 'a%20b');
});

test('an unknown format is a runtime error, which try catches', () => {
  for (const name of ['foo', 'TEXT', 'json_1', '1', '__proto__', 'toString']) fails(`@${name}`, 1, `${name} is not a valid format`);
  gives('try @foo catch .', 1, 'foo is not a valid format');
  gives('1, @foo?', 1, 1);
  fails('@foo "a\\(1)"', 1, 'foo is not a valid format');
  fails('format(.)', '', ' is not a valid format');
  fails('format(.)', '@json', '@json is not a valid format');
  fails('format(.)', null, 'null (null) is not a valid format');
  fails('format(.)', { a: 1 }, 'object ({"a":1}) is not a valid format');
  gives('def f: @foo; 1', null, 1);
});

test('a format/1 of the program is what @name calls', () => {
  gives('def format(f): "X"+f; @json, @html "a\\(1)"', null, 'Xjson', 'aXhtml');
  gives('def format(f): "x"; def g: @json; def format(f): "y"; g, @html', null, 'x', 'y');
  gives('def format: 7; @json, format', 'a', '"a"', 7);
  refuses('def format(f): nope; @json');
});
