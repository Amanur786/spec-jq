# L57-formats

`@name`, `@name "...\(e)..."`, `format(f)`, and the formats `@text`, `@json`, `@html`, `@uri`, `@urid`. All of it is in
`src/eval/formats.js`, checked against the `jq-1.8.2` binary.

## Shape

- A bare `@name` is `{kind: 'Format', name}`.
- `@name "..."` is a `Template` (L04 `parseTemplate`) whose interpolations are each `Pipe(e, Format)`. The literal text
  is never formatted.
- The name is looked up when it runs: wave 4's refinements of a format are seen, and an unknown name is a runtime error.
  `@foo "abc"` has nothing to format, so it gives `"abc"`.
- In jq `@name` is the call `format("name")`. Where the program has its own `def format(f)` in scope, the parse function
  makes that `Call`, so reachability and path mode follow from the landed leaves.
- `Format` evaluates in a generator: `Try` (L15) guards only the pulling of outputs, so an eager throw would escape it.

## Formats

A value that is no string is first its JSON text.

| format | does |
|---|---|
| `@text` | the string as it is (L04 `renderText`) |
| `@json` | the JSON text (`dump`), a string quoted |
| `@html` | `&amp;` `&lt;` `&gt;` `&apos;` `&quot;`, and NUL as the two characters `\0`; nothing else changes |
| `@uri` | every UTF-8 byte but `A-Z a-z 0-9 - _ . ~` as `%XX`, upper-case hex |
| `@urid` | decodes `%XX` (either case); `+` is a plus; text outside an escape is kept |

`@urid` is strict. These raise `string (<text>) is not a valid uri encoding`:

- a bad or cut escape (`%ZZ`, `%`, `%4`);
- a cut multi-byte sequence (`%C3`, `%C3A`, `%C3é`);
- a stray continuation byte (`%80`);
- overlong forms, surrogates, and code points past U+10FFFF.

## Errors

- A name that is a string: `<name> is not a valid format`.
- A name of another type: `<type> (<value>) is not a valid format`.
- A name ends at its first NUL, as a C string: `format("json\u0000x")` is `@json`, and the message quotes it whole.

## Left to other leaves

- `.@name "key"`: jq reads it as `."key"`. The parser core's `.` takes a string token only, so it does not compile here.
- `{@name "key": v}` is L08's object key.
- Plain `"\(e)"` (L04) does not call a program's own `format/1`, and a `Template` does not raise when one gives a value
  that is not a string.
- A number literal's own text (`1e300` as `1E+300`) is wave 4's (L81, L86).
