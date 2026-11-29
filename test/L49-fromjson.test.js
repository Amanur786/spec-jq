import assert from 'node:assert/strict';
import test from 'node:test';
import { jq, JqError } from '../src/index.js';
import { parseJson, readNumber } from '../src/builtins/fromjson.js';

// Every expected value and message below is jq-1.8.2's own answer.

function parse(text) {
  return [...jq('fromjson', text)];
}

function failure(input) {
  try {
    parse(input);
  } catch (err) {
    assert.ok(err instanceof JqError, `${JSON.stringify(input)}: ${err}`);
    return err.value;
  }
  return assert.fail(`expected a JqError from ${JSON.stringify(input)}`);
}

const fails = (input, message) => assert.equal(failure(input), `${message} (while parsing '${input}')`, input);
const plain = (value) => JSON.parse(JSON.stringify(value));

test('fromjson reads every kind of JSON value', () => {
  assert.deepEqual(parse('null'), [null]);
  assert.deepEqual(parse('true'), [true]);
  assert.deepEqual(parse('false'), [false]);
  assert.deepEqual(parse('"abc"'), ['abc']);
  assert.deepEqual(parse('1.5'), [1.5]);
  assert.deepEqual(plain(parse('[1,2,{"a":[true,false,null]}]')), [[1, 2, { a: [true, false, null] }]]);
  assert.deepEqual(plain(parse('[{}, [], "", 0, false]')), [[{}, [], '', 0, false]]);
  assert.deepEqual(plain(parse('{"":""}')), [{ '': '' }]);
  assert.deepEqual(parse(' \t\r\n[\t1\t]\n '), [[1]]);
});

test('objects have null prototypes; a repeated key keeps its first place and its last value', () => {
  const [object] = parse('{"a":1,"b":3,"a":2}');
  assert.equal(Object.getPrototypeOf(object), null);
  assert.deepEqual(Object.entries(object), [['a', 2], ['b', 3]]);
  const [proto] = parse('{"__proto__":1}');
  assert.deepEqual(Object.keys(proto), ['__proto__']);
});

test('the input passes through try, and fromjson composes', () => {
  assert.deepEqual(plain([...jq('try fromjson catch .', '{"a": [1]}')]), [{ a: [1] }]);
  assert.deepEqual([...jq('try fromjson catch .', "{'a': 123}")], [
    "Invalid string literal; expected \", but got ' at line 1, column 5 (while parsing '{'a': 123}')",
  ]);
  assert.deepEqual([...jq('"[1,2]" | fromjson | .[1]', null)], [2]);
  assert.deepEqual([...jq('try ("1 2" | fromjson) catch "caught"', null)], ['caught']);
});

test('anything but a string cannot be parsed', () => {
  assert.equal(failure(1), 'number (1) only strings can be parsed');
  assert.equal(failure(1.5), 'number (1.5) only strings can be parsed');
  assert.equal(failure(null), 'null (null) only strings can be parsed');
  assert.equal(failure(true), 'boolean (true) only strings can be parsed');
  assert.equal(failure([1]), 'array ([1]) only strings can be parsed');
  assert.equal(failure({ a: 'b' }), 'object ({"a":"b"}) only strings can be parsed');
  assert.equal(failure(Array.from({ length: 40 }, (_, i) => i)), 'array ([0,1,2,3,4,5,6,7,8,9,10,1...]) only strings can be parsed');
});

test('numbers: decNumber syntax, nan and the infinities', () => {
  for (const text of ['nan', 'NaN', '-nan', '+nan', 'sNaN', '-sNaN', 'nan0', 'nan00', 'NAN', 'nAn']) {
    assert.ok(Number.isNaN(parse(text)[0]), text);
  }
  for (const text of ['Infinity', 'inf', '+Inf', 'InFiNiTy', '1e400', '1e99999999999', '1e2000000000']) {
    assert.equal(parse(text)[0], Infinity, text);
  }
  assert.equal(parse('-Infinity')[0], -Infinity);
  assert.equal(parse('-inf')[0], -Infinity);
  assert.equal(parse('-1e400')[0], -Infinity);
  const cases = [['+1', 1], ['01', 1], ['00012', 12], ['1.', 1], ['.5', 0.5], ['-.5', -0.5], ['00.5', 0.5],
    ['1E5', 1e5], ['1.e5', 1e5], ['1e+0005', 1e5], ['1e0000000000000000000001', 10], ['12e1', 120],
    ['123.456e-2', 1.23456], ['1e-5', 1e-5], ['1E+21', 1e21], ['1e-400', 0], ['0e99999999999', 0],
    ['5e-324', 5e-324], ['1.000', 1]];
  for (const [text, value] of cases) assert.equal(parse(text)[0], value, text);
  for (const text of ['-0', '-0.0', '-0e10', '-1e-400', '-1e-99999999999']) assert.ok(Object.is(parse(text)[0], -0), text);
  assert.deepEqual(parse('[nan]').map((a) => Number.isNaN(a[0])), [true]);
});

test('numbers round to 17 digits, half to even, before the nearest double', () => {
  assert.equal(parse('1.0000000000000001110223024625156540423631668090820312500001')[0], 1);
  assert.equal(parse('1.00000000000000011102230246251565404236316680908203125')[0], 1);
  assert.equal(parse('12345678901234567.5')[0], 12345678901234568);
  assert.equal(parse('12345678901234568.5')[0], 12345678901234568);
  assert.equal(parse('9999999999999999999')[0], 1e19);
  assert.equal(parse('100000000000000000001')[0], 1e20);
  assert.equal(parse('0.30000000000000004441')[0], 0.30000000000000004);
  assert.equal(parse('2.4703282292062328e-324')[0], 5e-324);
  assert.equal(parse('2.4703282292062327e-324')[0], 0);
  assert.equal(parse('1.7976931348623158e308')[0], 1.7976931348623157e308);
});

test('literals that are no number', () => {
  for (const text of ['.', '-', '+', 'n', 'True', 'NULL']) {
    fails(text, `Invalid numeric literal at EOF at line 1, column ${text.length}`);
  }
  for (const text of ['nan1', 'nana', 'infinit', 'Inf0', '1e', '1e+', '1.5e', '1.5E-', '1e5.5', '+-1', '1_0', '0x10', '1true']) {
    fails(text, `Invalid numeric literal at EOF at line 1, column ${text.length}`);
  }
  for (const text of ['nul', 'nu', 't', 'f', 'tru', 'truex', 'tRUE', 'truefalse']) {
    fails(text, `Invalid literal at EOF at line 1, column ${text.length}`);
  }
  fails("'a'", "Invalid string literal; expected \", but got ' at EOF at line 1, column 3");
  fails('é', 'Invalid numeric literal at EOF at line 1, column 2');
  fails('١', 'Invalid numeric literal at EOF at line 1, column 2');
  fails('[é]', 'Invalid numeric literal at line 1, column 4');
});

test('one value only: extra values, trailing garbage, nothing at all', () => {
  for (const text of ['1 2', '1 2 3', '1 2 x', '"a" "b"', '[1]2', '1\n2', '{}1', '[][]', 'nan nan']) {
    fails(text, 'Unexpected extra JSON values');
  }
  fails('1 x', 'Invalid numeric literal at EOF at line 1, column 3');
  fails('[1]x', 'Invalid numeric literal at EOF at line 1, column 4');
  fails(' [] x', 'Invalid numeric literal at EOF at line 1, column 5');
  fails('[1] [', 'Unfinished JSON term at EOF at line 1, column 5');
  fails('1[', 'Unfinished JSON term at EOF at line 1, column 2');
  fails('[1]]', "Unmatched ']' at line 1, column 4");
  fails('1]', "Unmatched ']' at line 1, column 2");
  fails('1}', "Unmatched '}' at line 1, column 2");
  fails('1,2', "Expected value before ',' at line 1, column 2");
  fails('nan,', "Expected value before ',' at line 1, column 4");
  fails('"a":1', "Expected string key before ':' at line 1, column 4");
  for (const text of ['', '  ', '\n', '\ufeff']) fails(text, 'Expected JSON value');
});

test('structure errors', () => {
  fails('[', 'Unfinished JSON term at EOF at line 1, column 1');
  fails('{', 'Unfinished JSON term at EOF at line 1, column 1');
  fails('[1,2,3,', 'Unfinished JSON term at EOF at line 1, column 7');
  fails('{"a":', 'Unfinished JSON term at EOF at line 1, column 5');
  fails(']', "Unmatched ']' at line 1, column 1");
  fails('}', "Unmatched '}' at line 1, column 1");
  fails('[{]', "Unmatched ']' at line 1, column 3");
  fails('[}', "Unmatched '}' at line 1, column 2");
  fails('{"a":}', "Unmatched '}' at line 1, column 6");
  fails('{"a":[}', "Unmatched '}' at line 1, column 7");
  fails(':', "Expected string key before ':' at line 1, column 1");
  fails('{"a"::1}', "Expected string key before ':' at line 1, column 6");
  fails('[1:2]', "':' not as part of an object at line 1, column 3");
  fails('{"a":1:2}', "':' not as part of an object at line 1, column 7");
  fails('{1:2}', 'Object keys must be strings at line 1, column 3');
  fails(',', "Expected value before ',' at line 1, column 1");
  fails('[1,,2]', "Expected value before ',' at line 1, column 4");
  fails('{,}', "Expected value before ',' at line 1, column 2");
  fails('[1,]', 'Expected another array element at line 1, column 4');
  fails('{"a":1,}', 'Expected another key-value pair at line 1, column 8');
  fails('{"a"}', 'Objects must consist of key:value pairs at line 1, column 5');
  fails('{"a","b"}', 'Objects must consist of key:value pairs at line 1, column 5');
  fails('{"a":1,"b"}', 'Objects must consist of key:value pairs at line 1, column 11');
  fails('[1 2]', 'Expected separator between values at line 1, column 5');
  fails('[true false]', 'Expected separator between values at line 1, column 12');
  fails('{"a" "b"}', 'Expected separator between values at line 1, column 8');
  fails('{"a":1 "b":2}', 'Expected separator between values at line 1, column 10');
});

test('lines and columns: a column counts UTF-8 bytes, a newline starts a line', () => {
  fails('[1,\n2,\nx]', 'Invalid numeric literal at line 3, column 2');
  fails('[1,\r\n2,\r\nx]', 'Invalid numeric literal at line 3, column 2');
  fails('1\r\n x', 'Invalid numeric literal at EOF at line 2, column 2');
  fails('"é" x', 'Invalid numeric literal at EOF at line 1, column 6');
  fails('"😀" x', 'Invalid numeric literal at EOF at line 1, column 8');
  fails('["é",x]', 'Invalid numeric literal at line 1, column 8');
  fails('\f1', 'Invalid numeric literal at EOF at line 1, column 2');
  fails('\u000b1', 'Invalid numeric literal at EOF at line 1, column 2');
});

test('string escapes', () => {
  assert.deepEqual(parse('"\\/\\b\\f\\n\\r\\t\\"\\\\"'), ['/\b\f\n\r\t"\\']);
  assert.deepEqual(parse('"\\u00e9\\u0000"'), ['é\u0000']);
  assert.deepEqual(parse('"\\ud83d\\ude00"'), ['😀']);
  assert.deepEqual(parse('"\\uD83D\\uDE00"'), ['😀']);
  assert.deepEqual(parse('"é\\ud800\\udc00"'), ['é𐀀']);
  assert.deepEqual(parse('"\\udc00"'), ['\ufffd']);
  assert.deepEqual(parse('"\\udc00\\udc00"'), ['\ufffd\ufffd']);
  assert.deepEqual(parse('"\\ud800\\udc00\\udc00"'), ['𐀀\ufffd']);
  assert.deepEqual(parse('"\\uffff"'), ['\uffff']);
  assert.deepEqual(parse('"\u007f\u0080"'), ['\u007f\u0080']);
  fails('"\\x"', 'Invalid escape at line 1, column 4');
  fails('"\\u0041\\x\\t"', 'Invalid escape at line 1, column 12');
  fails('["\\x" x', 'Invalid escape at line 1, column 5');
  fails('"\\u12"', 'Invalid \\uXXXX escape at line 1, column 6');
  fails('"\\u1é"', 'Invalid \\uXXXX escape at line 1, column 7');
  fails('"\\u12x4"', 'Invalid characters in \\uXXXX escape at line 1, column 8');
  fails('"\\u12é"', 'Invalid characters in \\uXXXX escape at line 1, column 8');
});

test('a high surrogate escape must be followed by a low one', () => {
  const pair = 'Invalid \\uXXXX\\uXXXX surrogate pair escape';
  fails('"\\ud800"', `${pair} at line 1, column 8`);
  fails('"\\ud800x"', `${pair} at line 1, column 9`);
  fails('"\\ud800\\u0041"', `${pair} at line 1, column 14`);
  fails('"\\ud800\\ud800"', `${pair} at line 1, column 14`);
  fails('"\\ud800\\udbff"', `${pair} at line 1, column 14`);
  fails('"\\uDFFF\\uD800"', `${pair} at line 1, column 14`);
  fails('"\\ud800\\u12"', `${pair} at line 1, column 12`);
  fails('"\\ud800\\uzzzz"', `${pair} at line 1, column 14`);
  fails('"\\ud800\\u12é"', `${pair} at line 1, column 14`);
  fails('["\\ud800"', `${pair} at line 1, column 9`);
});

test('unfinished strings and control characters', () => {
  fails('"abc', 'Unfinished string at EOF at line 1, column 4');
  fails('"\\', 'Unfinished string at EOF at line 1, column 2');
  fails('"\\u', 'Unfinished string at EOF at line 1, column 3');
  fails('"\\ud800\\"', 'Unfinished string at EOF at line 1, column 9');
  fails('{"', 'Unfinished string at EOF at line 1, column 2');
  const control = 'Invalid string: control characters from U+0000 through U+001F must be escaped';
  fails('"a\tb"', `${control} at line 1, column 5`);
  fails('"\u0001\\x"', `${control} at line 1, column 5`);
  fails('"\\x\u0001"', 'Invalid escape at line 1, column 5');
});

test('a NUL ends a literal token and the quoted text, as C strings do', () => {
  assert.deepEqual(parse('1\u00002'), [1]);
  assert.ok(Number.isNaN(parse('nan\u0000x')[0]));
  assert.equal(failure('"a\u0000b"'), "Invalid string: control characters from U+0000 through U+001F must be escaped at line 1, column 5 (while parsing '\"a')");
  assert.equal(failure('\u0000'), "Invalid numeric literal at EOF at line 1, column 1 (while parsing '')");
  assert.equal(failure('true\u0000'), "Invalid literal at EOF at line 1, column 5 (while parsing 'true')");
  assert.equal(failure('"x"\u0000'), "Invalid numeric literal at EOF at line 1, column 4 (while parsing '\"x\"')");
});

test('a byte order mark is skipped; a malformed one is refused', () => {
  assert.deepEqual(parse('\ufeff1'), [1]);
  assert.deepEqual(parse('\ufeff [2]'), [[2]]);
  for (const text of ['\ufec0', '\uff01', '\uf000', '\uffff1']) fails(text, 'Malformed BOM');
  fails('1\ufeff', 'Invalid numeric literal at EOF at line 1, column 4');
});

test('the depth limit: 10000 open entries, a pending key counting as one', () => {
  const arrays = (n) => '['.repeat(n) + ']'.repeat(n);
  const objects = (n) => '{"a":'.repeat(n) + '1' + '}'.repeat(n);
  const depthOf = (v) => {
    let d = 0;
    for (let x = v; x !== null && typeof x === 'object'; x = Array.isArray(x) ? x[0] : x.a) d += 1;
    return d;
  };
  assert.equal(depthOf(parse(arrays(10000))[0]), 10000);
  assert.equal(depthOf(parse(objects(5000))[0]), 5000);
  const limit = 'Exceeds depth limit for parsing';
  assert.ok(failure(arrays(10001)).startsWith(`${limit} at line 1, column 10001 (while parsing '[[[`));
  assert.ok(failure('['.repeat(10001)).startsWith(`${limit} at line 1, column 10001 (`));
  assert.ok(failure(objects(5001)).startsWith(`${limit} at line 1, column 25001 (`));
  assert.ok(failure('{"a":['.repeat(3334) + ']}'.repeat(3334)).startsWith(`${limit} at line 1, column 20004 (`));
  assert.ok(failure(arrays(10001)).endsWith(`${']'.repeat(10001)}')`));
});

test('parseJson and readNumber, for the leaves that build on fromjson', () => {
  assert.deepEqual(parseJson('[1.000]', (text) => `#${text}`), ['#1.000']);
  assert.throws(() => parseJson('[1x]', () => undefined), (err) => err.value === "Invalid numeric literal at line 1, column 4 (while parsing '[1x]')");
  assert.equal(readNumber('1e3'), 1000);
  assert.equal(readNumber('x'), undefined);
  assert.equal(readNumber(''), undefined);
});
