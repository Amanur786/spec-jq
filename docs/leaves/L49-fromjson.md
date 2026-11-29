# L49-fromjson

Implements the builtin `fromjson/0` in `src/builtins/fromjson.js`, with jq-1.8.2's JSON text parser in
`src/builtins/fromjson/parser.js` and its byte-level pieces in `src/builtins/fromjson/text.js`. It is a port of
`f_json_parse` (src/builtin.c) over `jv_parse_sized` (src/jv_parse.c, non-streaming path), with the number syntax of
`jv_number_with_literal` (src/jv.c, decNumber). Every answer and message here was checked against the jq-1.8.2 binary,
on the cases in `test/L49-fromjson.test.js` and on 50,000 fuzzed texts.

## Builtin

- `fromjson` is a `fn` builtin. A string input is parsed. Any other input raises
  `<type> (<value>) only strings can be parsed` (core `typeError`, so `dumpTrunc` quotes the value).
- The text must hold exactly one JSON value. Otherwise it raises `<message> (while parsing '<text>')`, where `<text>`
  is the whole input cut at its first NUL, as C's `%.*s` writes it.

## The parser

- It runs over the string's **UTF-8 bytes**, using jq's state machine: a stack of open arrays, objects and pending
  object keys, plus `next`, the value just read. It is not recursive, so deep nesting uses no JS stack.
- **Positions.** The column is incremented for each byte and goes back to 0 after a `\n`, when the line count goes up.
  A message raised while scanning ends `at line L, column C`. One raised at the end of the text ends
  `at EOF at line L, column C`.
- **Literals.** A literal is a run of bytes that are not whitespace (space, `\t`, `\r`, `\n`), structure (`[ ] { } : ,`)
  or a quote. It is checked when the byte after it arrives, or at the end of the text. Anything else, `\f` included,
  is literal text.
  - A run that starts with `t` must be `true`, one that starts with `f` must be `false`, and one that starts with `nu`
    must be `null`. Otherwise jq raises `Invalid literal`.
  - A run that starts with `'` raises `Invalid string literal; expected ", but got '`.
  - Any other run is read as a number, up to its first NUL, under decNumber's syntax. If that fails jq raises
    `Invalid numeric literal`.
- **Numbers.** These forms are accepted:
  - `[+-]` followed by digits with at most one `.` (`1.`, `.5`, `01`), then an optional exponent `e`/`E` `[+-]` digits;
  - `inf` or `infinity` in any case, with an optional sign, which is ±Infinity;
  - `nan` or `snan` in any case, with an optional sign, followed only by zeros (`nan0`), which is NaN. A payload such as
    `nan1` is refused.

  The double is the decimal rounded to 17 significant digits (half to even), then converted to the nearest double
  (`jvp_literal_number_to_double`). So
  `1.0000000000000001110223024625156540423631668090820312500001` reads as `1`, where `Number()` would give
  `1.0000000000000002`. Overflow gives ±Infinity and underflow gives ±0 (`-1e-400` is `-0`).
- **Strings.**
  - Escapes are decoded once the closing quote is reached, so their errors carry that quote's column. The first
    problem in the string, in order, decides the message.
  - The valid escapes are `\" \\ \/ \b \f \n \r \t \uXXXX`. Any other escape raises `Invalid escape`.
  - A `\u` escape needs four bytes after the `u`, or it raises `Invalid \uXXXX escape`. Those bytes must be hex digits,
    or it raises `Invalid characters in \uXXXX escape`. The check counts bytes, not characters, so `"\u12é"` raises
    the second message.
  - A high surrogate escape must be followed immediately by a low surrogate escape, or it raises
    `Invalid \uXXXX\uXXXX surrogate pair escape`. A lone low surrogate escape becomes U+FFFD.
  - A raw byte from U+0000 to U+001F raises
    `Invalid string: control characters from U+0000 through U+001F must be escaped`. DEL and anything above it are
    allowed.
- **Structure messages.** These follow `parse_token`:
  - `Unmatched ']'`, `Unmatched '}'`;
  - `Expected separator between values`;
  - `Expected value before ','`, `',' not as part of an object or array`;
  - `Expected string key before ':'`, `':' not as part of an object`, `Object keys must be strings`;
  - `Objects must consist of key:value pairs`;
  - `Expected another array element`, `Expected another key-value pair`;
  - `Unfinished JSON term at EOF`, `Unfinished string at EOF`.
- **Depth limit.** `[` or `{` raises `Exceeds depth limit for parsing` once 10000 entries are already open. A pending
  object key counts as one entry, so 10000 nested arrays parse but 5001 nested `{"a":` do not.
- **One value.** The parser is asked for a value twice, as `jv_parse_sized` asks:
  - no value at all (an empty text or only whitespace) raises `Expected JSON value`;
  - a second value raises `Unexpected extra JSON values` (`1 2`, `[1]2`, `1 2 x`);
  - an error after the first value is that error (`1 x`, `[1] [`).

  A structure byte straight after a top-level literal is still read, so `1]` raises `Unmatched ']'` and `1,2` raises
  `Expected value before ','`.
- **Byte order mark.** A leading UTF-8 BOM is skipped. A text whose first bytes start one but break off raises
  `Malformed BOM`: that is any first character from U+F000 to U+FFFF other than U+FEFF.
- **Objects.** They have null prototypes. When a key repeats, the key keeps its first position and takes the last
  value.

## Exports

- `parseJson(text, number = readNumber)` and `readNumber(text)` are exported from `src/builtins/fromjson.js`.
  `parseJson` returns the value or throws the JqError described above. The `number` hook receives a numeric token's
  text and returns `undefined` when the token is not a number. L84-literal-parse can use it to build literals while the
  syntax and messages stay this leaf's.
- Numbers are doubles here. jq-1.8.2 keeps a parsed number's literal text (`"1.000" | fromjson` prints `1.000`), and
  that belongs to wave 4 (L84).

Active Codex revalidation, 2026-11-29: overlaid only L49 owned files onto official aa704fc4; 17 node tests and 19 targeted jq-1.8.2 differential cases passed; gate ok with zero violations. Literal-text cases such as 1e309 are excluded by the wave 1–3 contract; Infinity requires jq dump normalization when comparing.

Revalidated at official 53f290ec on 2026-11-29: 17 tests, 19 targeted differential cases and official-base static gate pass.
