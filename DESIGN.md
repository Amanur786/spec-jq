# spec-jq: the design

spec-jq is jq, the JSON processor, written again in plain JavaScript: ES modules for node 22, no dependencies, no
I/O. Its behaviour is jq 1.8.2's, exactly: every hidden case is checked against the `jq-1.8.2` binary. "Checked" is
the word: a passing suite is evidence, never a proof.

The work is cut into **80 leaves** (design/dag.json). Each leaf is one piece of the language or of the builtin library
with its own files, a weight, a layer, and the leaves it builds on. The seed already holds every leaf's file as a stub
that is wired in and reachable from `src/index.js`, so a pull request for a leaf replaces that leaf's own files and
touches no other leaf's. This document is the contract those files are written to.

- [The public API](#the-public-api)
- [Values](#values)
- [Errors](#errors)
- [The pipeline](#the-pipeline)
- [Tokens](#tokens)
- [The parser](#the-parser)
- [The AST](#the-ast)
- [Evaluation](#evaluation)
- [Builtins](#builtins)
- [Path mode](#path-mode)
- [Patterns](#patterns)
- [The registry](#the-registry)
- [Layers and imports](#layers-and-imports)
- [Leaves](#leaves)
- [What a pull request must meet](#what-a-pull-request-must-meet)
- [Out of scope, and where this design parts from jq](#out-of-scope-and-where-this-design-parts-from-jq)

## The public API

`src/index.js` exports `jq(filter, input)`:

- `filter` is jq program text; `input` is one JSON value (what `JSON.parse` returns).
- It returns an **iterator** of the program's outputs, in jq's order. Each output is a plain JSON value (see
  [Values](#values)).
- A runtime error throws a `JqError` (`err.name === 'JqError'`) after the outputs that came before it. Its `value` is
  exactly what jq's `try F catch .` would see: for an error jq raises itself, its message string, letter for letter.
- A program jq refuses to compile throws a `JqCompileError` (`err.name === 'JqCompileError'`), at the call or at the
  first `next()`. Its message is never compared: only that it is a compile error.
- Anything else thrown is a bug. The runner records it as an internal error, which never matches jq.

`jq` keeps no state from one call to the next that changes an answer.

## Values

jq values are plain JSON values, and nothing else:

| jq | JavaScript |
|---|---|
| null, true, false | `null`, `true`, `false` |
| number | a JS double. NaN and the infinities exist (jq's `nan`, `infinite`); there is no other number type |
| string | a well-formed JS string (no lone surrogate). Length, indices and slices count **code points**, as jq does, never UTF-16 units |
| array | a dense JS array |
| object | a plain object with a **null prototype** (`Object.create(null)`), so no key ever reaches `Object.prototype` |

- `src/core/value.js` holds `typeOf` (jq's type names), `isObject`, `truthy`, `newObject`, `objectOf`, `hasKey`,
  `fromJS` (the input import: objects copied onto null prototypes, lone surrogates read as U+FFFD; no case input
  holds one) and `identical` (path mode's identity).
- **Never change a value another part of the program can see.** Build a new array or object. Iteration, closures and
  backtracking all share values.
- Object keys keep JavaScript's own order. jq keeps insertion order, which differs only for integer-like keys such as
  `"0"` or `"17"`. The hidden cases never let that difference show.
- Numbers are IEEE doubles. jq 1.8.2 also keeps a number literal's original text (`1.000`, `1E+21`, 30 digits). This
  design does not. The hidden cases never let that difference show either (see the last section).

## Errors

`src/core/errors.js`:

- `JqError(value)`: a runtime error. `value` is any jq value: `error({"a":1})` raises the object, and `error(null)` is
  caught as `null`.
- `JqCompileError(message)`: a syntax error, an unbound `$name`, an unknown `name/arity`, a `break` with no label.
- `Break(label)`: what `break $name` throws on its way to its `label`. It is not an `Error`, and no `try` catches it.
- `notImplemented(leaf)`: a stub's body. It throws a `JqError` whose value is `spec-jq: not implemented: <leaf id>`.
  That string is never a jq message, so a stub never passes a case.

jq's own messages are compared **exactly**, so they are built in one way everywhere:

- `src/core/dump.js` is jq's JSON text of a value: what `jq -c` prints, what `tojson` and `tostring` answer, what
  string interpolation writes and what every message quotes.
  - Numbers follow jq-1.8.2's `jvp_dtoa_fmt`: the shortest digits that read back to the same double, plain while the
    point is no more than 15 places past the last digit and no more than 3 zeros sit after `0.`, else exponent form
    with at least two digits. So `1e+17`, `1e-05`, `1000000000000000`, `0.0001`.
  - NaN prints `null`. The infinities print as the largest double, `1.7976931348623157e+308`. `-0` prints `-0`.
  - Strings escape `"`, `\`, the control characters and DEL; nothing else is escaped.
- `dumpTrunc(value)` is jq's `jv_dump_string_trunc` with jq's 30-byte buffer, which every value quoted in an error
  message goes through. A long value is cut to at most 29 bytes of UTF-8, ending `...` plus the closing `"`, `]` or
  `}`.
- `src/core/messages.js` holds jq's two type-error shapes, returning the `JqError` to throw:
  - `typeError(1, 'has no keys')` gives `number (1) has no keys`;
  - `typeError2({}, 1, 'cannot be added')` gives `object ({}) and number (1) cannot be added`;
  - `describe(v)` gives the `<type> (<value>)` part alone.
- A message of any other shape is written where it is raised, from `typeOf` and `dumpTrunc`, to the letter of jq's
  source (`src/builtin.c`, `src/jv.c`, `src/jv_aux.c`, `src/execute.c` at tag `jq-1.8.2`). For example, `1 | .a`
  raises `Cannot index number with string ("a")` (jv_get's `Cannot index %s with %s (%s)`), and `"a" | .[0]` raises
  `Cannot index string with number (0)`. `1 / 0` is a runtime error. `limit(-1; f)` raises
  `limit doesn't support negative count`.

## The pipeline

```
jq(filter, input)                        src/index.js      (L01-api)
  compile(filter)                        src/compile.js    (L01-api)
    tokenize(text) -> Token[]            src/lexer/        (L02-lexer)
    parseProgram(tokens, scope) -> AST   src/parser/       (L03-parser), with each construct's parse function
  evaluate(ast, fromJS(input), env)      src/core/eval.js  -> each node kind's evaluator, lazily
```

`src/modules.js` imports every module once, so every leaf's registrations are in place before the first filter runs.

## Tokens

`src/core/syntax.js` is the vocabulary: `KEYWORDS`, `PUNCTUATION` (longest first), `BINDING_POWER`,
`POSTFIX_POWER`, `STATEMENT_POWER`, `BINARY_OPERATORS` and `tokenKey`. A token is `{type, value, start, line}`:

| type | value |
|---|---|
| `punct` | the text: `?//` `//=` `\|=` `+=` `-=` `*=` `/=` `%=` `==` `!=` `<=` `>=` `//` `..` `.` `?` `=` `;` `,` `:` `\|` `+` `-` `*` `/` `%` `$` `<` `>` `[` `]` `{` `}` `(` `)` |
| `keyword` | `and as break catch def elif else end foreach if import include label module or reduce then try`, and `$__loc__` |
| `ident` | a name, `[a-zA-Z_][a-zA-Z_0-9]*`, with `::` segments kept whole |
| `field` | `.name`: the name, no dot. A keyword is a field here, as in `.and` |
| `binding` | `$name`: the name, no `$` |
| `format` | `@name`: the name, no `@` |
| `number` | the double. `1`, `1.5`, `.5`, `1.`, `1e3`, `1.5E-2` |
| `string` | its parts: an array of strings and token arrays. Each token array is one `\(...)` interpolation's tokens, ending with its own `eof`. A string with no interpolation is `[text]`. Escapes: `\" \\ \/ \b \f \n \r \t \uXXXX`, exactly JSON's, as jq hands them to its JSON parser. A high surrogate escape must be followed at once by a low surrogate escape, and the pair is joined; a high one alone (`"\ud800"`, `"\ud800x"`, `"\ud800A"`) is a compile error. A lone **low** surrogate escape (`"\udc00"`) becomes U+FFFD. Any other escape is a compile error. A raw newline inside a string is allowed |
| `eof` | `null`, the last token |

Whitespace is space, tab, CR and LF. A comment runs from `#` to the end of the line: a backslash just before the
newline continues it onto the next line, and `\\` is a backslash pair. Any other character is a compile error.

`tokenKey(token)` is the key a token's syntax is registered under: the text for `punct` and `keyword`, else the type.

## The parser

The parser core (L03-parser) is a Pratt parser over the binding powers of jq-1.8.2's grammar. It holds **no** construct
of its own except the `Binary` operators. Each construct's parse function comes from the registry, under the leaf that
owns the construct.

| power | operators | associativity |
|---|---|---|
| 10 | `\|` | right |
| 20 | `,` | left |
| 25 | `as` (the binder `Expr as Patterns \| Query`) | right |
| 30 | `//` | right |
| 40 | `=` `\|=` `+=` `-=` `*=` `/=` `%=` `//=` | none |
| 50 | `or` | left |
| 60 | `and` | left |
| 70 | `==` `!=` `<` `<=` `>` `>=` | none |
| 80 | `+` `-` | left |
| 90 | `*` `/` `%` | left |
| 100 | postfix suffixes: `.name`, `."s"`, `[e]`, `[]`, `[a:b]`, `?` | |

`parseExpr(minBp)` runs as follows:

1. **A statement.** If the token is a statement key (`def`, `label`) and `minBp <= STATEMENT_POWER` (20), its
   `statement` parse function reads the statement *and the whole query after it*: `def f: 1; f, 2` scopes `f, 2`.
2. **Otherwise a prefix.** The token's `prefix` parse function reads a term. There are two special cases:
   - A bare `.` followed by `[` is `Identity`, and the `[` is then read as a suffix.
   - A bare `.` followed by a string is `Identity` plus the `dotstring` suffix: the `.` prefix function returns
     `Identity` and consumes nothing more, and the core then consumes the string token and calls the `dotstring`
     postfix function with `Identity` as `left` and the string token as `token`. So `."a"` and `.a."b"` reach the same
     function.
3. **The suffix loop.** After any prefix, the core keeps reading postfix suffixes. The postfix keys are:
   - `field` for a field token;
   - `[` for `[` (index or slice);
   - `[]` for `[` followed by `]`;
   - `dotstring` for `.` followed by a string;
   - `?` for `?`.

   A `.` followed by `[` is skipped, so `.a.[0]` reads as `.a[0]`.

   **A `?` straight after an index, a slice or `[]` belongs to that suffix**, as in jq's grammar (`Term FIELD '?'`,
   `Term '[' Query ']' '?'`, `Term '[' ']' '?'` and the like: jq's `INDEX_OPT` and `EACH_OPT`). The function that
   reads `.name`, `."s"`, `[e]`, `[a:b]` or `[]` (the `field` prefix included: `.a?` at the start of a term) accepts
   one `?` right after it and sets `optional: true` on its `Index`, `Slice` or `Iterate` node. An optional step drops
   only **its own** error, the one the index, slice or iteration itself raises: an error of the term before it, or of
   the key or bounds, still propagates. So `1 | .a.b?` raises `Cannot index number with string ("a")` (from `.a`),
   while `1 | (.a.b)?` gives nothing. Every other `?`, after any other term or after a `?` (`.a??`), reaches the `?`
   postfix and is a `Try` with no handler.
4. **The infix loop.** While the next token is an infix operator whose power is greater than `minBp`:
   - an operator in `BINARY_OPERATORS` becomes `{kind: 'Binary', op, left, right}`, built by the core;
   - any other operator calls its `infix` parse function.

   After a `none` operator, another operator of the same power is a compile error.

A program with no tokens but `eof` (an empty program, or one of whitespace and comments only) is a compile error, as in
jq: it has no main query (`Top-level program not given (try ".")`, src/linker.c). Only jq's command line reads a
*missing* program as `.`.

**What a parse function is handed.** Each kind of parse function gets its first token already consumed:

| table | called as | already consumed |
|---|---|---|
| `prefix`, `statement` | `parse(p, token)` | `token` itself |
| `infix` | `parse(p, left, token)` | the operator `token` |
| `postfix` `field` | `parse(p, left, token)` | the field token, handed as `token` |
| `postfix` `[` | `parse(p, left, token)` | the `[` (and a skipped `.` before it); the function reads the rest through `]` |
| `postfix` `[]` | `parse(p, left, token)` | **both** brackets; `token` is the `[` |
| `postfix` `dotstring` | `parse(p, left, token)` | the `.` and the string token, handed as `token` |
| `postfix` `?` | `parse(p, left, token)` | the `?` |

A postfix function that takes a trailing `?` (see step 3) consumes it itself, with `p.accept('?')`.

**The parser object `p`** that the core hands every parse function:

| member | does |
|---|---|
| `p.peek(n = 0)` | the token `n` ahead, without consuming it |
| `p.next()` | consumes and returns the current token |
| `p.at(key)` | whether the current token's key is `key` |
| `p.accept(key)` | consumes and returns the token if `p.at(key)`, else `null` |
| `p.expect(key)` | consumes and returns the token, else throws a `JqCompileError` |
| `p.fail(message)` | throws a `JqCompileError` |
| `p.parseQuery()` | a whole query (statements, `\|`, `,`) up to a closing token |
| `p.parseExpr(minBp)` | an expression whose operators bind tighter than `minBp` |
| `p.parsePostfix()` | one term with its suffixes, i.e. `p.parseExpr(POSTFIX_POWER)`: the operand of `try`, `catch` and unary `-` |
| `p.parseRight(token)` | the right operand of the infix `token`, by its power and associativity |
| `p.parseTokens(tokens)` | a whole query from another token list (an interpolation's), in the current scope |
| `p.scope`, `p.withScope(env, fn)` | the compile-time scope (an `Env`, see [Evaluation](#evaluation)); `withScope` runs `fn` under `env` and restores the old scope |

**Grammar notes:**

- `reduce` and `foreach` read their source with `p.parseExpr(BINDING_POWER.as.bp)`, so it stops at `as`.
- An object value is an `Expr` with `|` allowed: read it with `p.parseExpr(BINDING_POWER.as.bp)` and join on `|`.
- `try` and `catch` take `p.parsePostfix()`.
- `if` takes whole queries.
- `true`, `false` and `null` are identifiers that the call leaf reads as literals.

**Names are resolved while parsing.** A `$name` must be bound by an enclosing `as`, `reduce`, `foreach`, a `$`
parameter or a pattern. A call must name a `def` in scope, which sees itself and the defs before it, or a registered
builtin of that arity. A `break $name` needs an enclosing `label $name`. Anything else is a `JqCompileError`, raised
before any output. One exception, as in jq-1.8.2: the `$name`s and calls in the body of a `def` the program never
reaches (no call from the main query, or from a reached def's body, names it) are not resolved, so `def f: $x; 1` and
`def f: g; 1` give 1, while `def f: $x; f` does not compile (L16-def).

**Constant object keys are checked while parsing.** jq folds constants as it parses (src/parser.y `constant_fold`,
`gen_const_array`, `gen_const_object`, `check_object_key`), and a `(query)` key that is a constant but not a string is
a compile error: `{(1): 2}`, `{(1 + 1): 2}`, `{(null): 1}`, `{(true): 1}`, `{([]): 1}`, `{({}): 1}` do not compile. A
key that is not a constant is checked when it runs, and raises `Cannot use <type> (<value>) as object key` for each
value that is not a string: `{(-1): 2}` (unary minus is a call in jq, never folded), `{(1, 2): 3}`, and `{(.a): 1}`
on `{"a": 1}`. A node is a constant when it is:

- a `Literal`, or a `Template` with no interpolation;
- a constant with `.` piped into it or out of it (`. | 1`, `1 | .`: jq's `.` is no code at all);
- a `Binary` whose two sides are constants and whose operator does not raise on them (`1 + 1` folds to `2`; `1 / 0`
  is not folded, and raises when it runs);
- `[]`, or an array of constants joined by a left-nested `,` (`[1, 2, 3]`, not `[1, (2, 3)]`);
- an object whose every key and value is a constant, every key a string.

The same rule holds for an object pattern's `(query)` key (`. as {(1): $x} | $x` does not compile).

## The AST

A node is `{kind, ...fields}`, built by its owner's parse function and read by its evaluator and its path-mode
evaluator. A path-mode evaluator may belong to another leaf, so these shapes are fixed:

| kind | fields | owner |
|---|---|---|
| `Identity` | | L04-basics |
| `Literal` | `value` | L04-basics |
| `Pipe`, `Comma` | `left`, `right` | L04-basics |
| `Template` | `parts`: strings and nodes | L04-basics |
| `Var` | `name` (no `$`) | L05-vars |
| `Bind` | `source`, `patterns`, `body` | L05-vars |
| `Index` | `target`, `key` (a node; `.foo` is `Literal "foo"`), `optional` (`true` for `.foo?`, `.[e]?`, `."s"?`; absent otherwise) | L06-access |
| `Slice` | `target`, `from`, `to` (a node, or `null` for an open end), `optional` (`true` for `.[a:b]?`) | L06-access |
| `Iterate` | `target`, `optional` (`true` for `.[]?`) | L07-iterate |
| `ArrayCons` | `body` (a node, or `null` for `[]`) | L08-collections |
| `ObjectCons` | `entries`: `{key, value}` nodes, shorthands already expanded (`{a}` is `{key: Literal "a", value: Index(Identity, Literal "a")}`) | L08-collections |
| `Negate` | `operand` | L09-additive |
| `Binary` | `op`, `left`, `right` | core (`src/core/eval.js`); each `op` is its leaf's |
| `Call` | `name`, `args` (nodes) | L12-call |
| `And`, `Or` | `left`, `right` | L13-logic |
| `If` | `cond`, `then`, `else` (a node or `null`; `elif` is a nested `If` in `else`) | L14-if |
| `Try` | `body`, `handler` (a node or `null`; a postfix `?` that no index, slice or `[]` took is `Try` with no handler) | L15-try |
| `FuncDef` | `name`, `params` (`'f'`, or `'$x'` with its `$`), `body`, `rest` | L16-def |
| `Reduce` | `source`, `patterns`, `init`, `update` | L17-reduce |
| `Alternative` | `left`, `right` | L21-alternative |
| `Foreach` | `source`, `patterns`, `init`, `update`, `extract` (a node or `null`) | L22-foreach |
| `Label` | `name`, `body` | L23-label-break |
| `Break` | `name` | L23-label-break |
| `Update` | `left`, `right` (`\|=`) | L29-update |
| `Assign` | `left`, `right` (`=`) | L30-assign |
| `UpdateOp` | `op` (`+=` ... `//=`), `left`, `right` | L31-update-ops |
| `Format` | `name` (a bare `@name`) | L57-formats |

An `@name "..."` string is a `Template` whose interpolations the formats leaf wrapped: `Pipe(e, Format)`, through
`parseTemplate(p, token, wrap)`.

## Evaluation

`src/core/eval.js` is the calling convention, and the only place it lives:

- `evaluate(node, input, env)` returns an **iterable** of output values, produced **lazily** in jq's order. An
  evaluator is normally a generator function.
  - Backtracking is iteration: `.[] | f` runs `f` on each output in turn.
  - A consumer may stop early (`first(f)`, `limit`), so never rely on running to the end.
  - A runtime error is a thrown `JqError`, after the outputs already yielded.
- `evaluatePaths(node, pv, env)` is [path mode](#path-mode).
- `argCombos(args, input, env)` yields every tuple of the argument nodes' outputs, the **first argument varying
  fastest**. That is jq's order for its C-coded builtins: `[pow(1,2; 3,4)]` is `pow(1;3), pow(2;3), pow(1;4),
  pow(2;4)`.
- `Binary` nodes go through the core. The right side's outputs are outermost and the left side's innermost, so
  `[(1,2) + (10,20)]` is `[11,12,21,22]`. Each pair goes to the operator function its leaf registered.

**Order rules to keep:**

- `a, b` yields all of `a`, then all of `b`.
- `a | b` runs all of `b` on each output of `a`.
- `if` runs a branch for each output of the condition.
- An index or a slice runs its key (or its bounds, the start outermost) on the term's input **before** the term, so
  the key's outputs are outermost and the term's fastest, as jq's bytecode does.
- Object construction and interpolation multiply out their parts in jq's order. Check it against jq.

**Environments.** `src/core/env.js` `Env` is persistent: `withVar(name, value)`, `withFunc(name, arity, definition)`
and `withLabel(name, id)` each return a new `Env`. `getVar`, `getFunc` and `getLabel` look up the innermost binding.
The parser uses the same class for its compile-time scope.

- A function definition is `{params, body, env}`. A filter argument is passed as a closure: a definition with no
  params, the argument node as its body, and the caller's `env`.
- A `$x` parameter binds `$x` once for each output of its argument, run on the call's input in the caller's `env`,
  and binds `x` as a filter too. The **first** `$` argument is outermost and the last fastest: jq's
  `def f($a; $b): body` is `def f(a; b): a as $a | b as $b | body` (src/compile.c `gen_function`), so with body
  `$a + $b`, `[f(1,2; 10,20)]` is `[11,21,12,22]`. This is the opposite of `argCombos`, which is only the order of the
  `fn` builtins.
- A def's body sees the def itself, so it can recurse.

## Builtins

A builtin is registered with `defineBuiltin(definition)`. The definition is `{name, arity, ...}` with **exactly one**
of these three forms:

| form | called as | for |
|---|---|---|
| `fn(input, ...args)` returns a value | once for each `argCombos` tuple of the argument values | value builtins, like jq's C-coded ones: `length`, `has(k)`, `setpath(p; v)` |
| `gen(input, args, env)` returns an iterable | once; each arg is a closure `{node, env}` to evaluate as the builtin needs (`evaluate(arg.node, x, arg.env)`) | builtins that take filters: `map(f)`, `path(f)`, `limit(n; f)`, `empty` |
| `params` and `body` | the body is jq source, compiled once by the call leaf with only the builtins in scope, e.g. `{name: 'map', arity: 1, params: ['f'], body: '[.[] \| f]'}` | builtins jq itself defines in jq (`src/builtin.jq`) |

A builtin that is a **path expression** in jq must work in path mode. These are `getpath`, `recurse` and `..`,
`first`, `last`, `nth`, `limit` and `skip`. It does so in one of two ways:

- written in jq source (its body then has a path mode);
- a `paths(pv, args, env)` generator on the definition.

Builtins that pass their input on unchanged (`select`, `arrays`), output nothing (`empty`) or raise (`error`) need
nothing extra: the identity rule below covers them.

In the seed, a wave-1 leaf's builtins are `fn` stubs, and every later wave's are `gen` stubs: a generator that raises
the leaf's not-implemented error on its first step, before any argument is evaluated, so no case passes on a stub by
giving no output (`first(empty)`, `limit(0; 1)`). The leaf's pull request picks the right form.

## Path mode

`path(f)`, `paths`, `del`, `to_entries`, `|=`, `=` and the other assignments evaluate `f` in path mode. In path mode
each output is a pair `pv = {path, value}`:

- `path` is an array of keys (numbers, strings, and `{start, end}` objects for slices), or `null` when the output is no
  path of the input;
- `value` is what sits there (`null` when the path is absent).

- `evaluatePaths(node, pv, env)` runs the path-mode evaluator registered for the node's kind (`definePaths`).
- A node kind with none follows **jq's identity rule**. The node runs in value mode on `pv.value`, and each output
  keeps `pv.path` when it is identical to `pv.value` (`identical`: the same array or object, the same double, the same
  constant), else it becomes a non-path (`path: null`).
- A non-path that reaches an index, an iteration or the end of `path(f)` raises jq's messages:
  - `Invalid path expression near attempt to access element <key> of <value>`;
  - `Invalid path expression near attempt to iterate through <value>`;
  - `Invalid path expression with result <value>`.

  Each `<...>` is `dumpTrunc`'s text.
- An `optional` `Index`, `Slice` or `Iterate` honours its flag in path mode too: a step that raises its own error
  (`1 | path(.a?)`, `1 | path(.[]?)`) gives no path and no error. The invalid-path-expression errors above are not its
  own and still raise: `null | path(1 | .a?)` raises `Invalid path expression near attempt to access element "a" of 1`
  (jq's `INDEX_OPT` and `EACH_OPT` check the path before they index).
- L26-paths registers the path evaluators of `.`, `|`, `,`, `Index`, `Slice`, `Iterate`, `Call` (user defs,
  jq-source builtins, a builtin's `paths`), `FuncDef` and `Bind`. L27-paths-control registers those of `If`,
  `Alternative`, `Try`, `Reduce`, `Foreach` and `Label`.

## Patterns

`src/core/patterns.js` is destructuring's one entry point, so `as`, `reduce` and `foreach` bind alike.

- `destructure(pattern, value, env)` returns each `Env` that binding `pattern` to `value` gives.
- `bindPatterns(patterns, value, env, body)` yields `body(env)`'s outputs for each binding.

A binder holds a list of patterns: one, or several joined by `?//`. The pattern shapes are:

- `{kind: 'VarPattern', name}` (bound by the core);
- `{kind: 'ArrayPattern', elements}`;
- `{kind: 'ObjectPattern', entries: [{key, bind, pattern}]}`:
  - `key` is a node, evaluated with the destructured value as `.`;
  - `bind` is the `$name` of the `{$name}` and `{$name: p}` forms, or `null`;
  - `pattern` is the sub-pattern, or `null`.

L05-vars reads a `$name` pattern itself and reaches `[`, `{` and `?//` through the registry's `pattern` syntax table.
L24-destructure registers the `ArrayPattern` and `ObjectPattern` matchers, and L25-destructure-alt the `Alternatives`
binder.

## The registry

`src/core/registry.js` holds the tables that make the design table-driven. Each leaf's module fills its own entries as
it loads, and a key defined twice throws at load.

| define | read | key, entry |
|---|---|---|
| `defineSyntax(table, key, parse)` | `syntaxOf` | `prefix`, `statement`: `parse(p, token)`; `infix`, `postfix`: `parse(p, left, token)`; `pattern`: `parse(p, token)`, and for `?//`, `parse(p, first)` returning the patterns list |
| `defineNode(kind, evaluate)` | `nodeOf` | `evaluate(node, input, env)` |
| `definePaths(kind, paths)` | `pathsOf` | `paths(node, pv, env)` |
| `definePattern(kind, match)` | `patternOf` | `match(pattern, value, env)` returns Envs. `Alternatives`: `bind(patterns, value, env, body)` |
| `defineOperator(op, fn)` | `operatorOf` | `fn(left, right)` returns a value |
| `defineBuiltin(definition)` | `builtinOf(name, arity)`, `builtinKeys()` | see [Builtins](#builtins) |
| `defineFormat(name, fn)` | `formatOf` | `fn(value)` returns a string |

## Layers and imports

`design/dag.json` `layers` is the import direction: **core, lexer, parser, eval, builtins, api**. A module may import
from its own layer or an earlier one, never a later one.

- A module's layer is its leaf's. A `src/core/**` module is in `core`.
- The registry is how an earlier layer reaches a later one: the parser core never imports a construct, and the
  evaluator never imports a builtin.

| directory | layer | holds |
|---|---|---|
| `src/core/` | core | shared and complete in the seed: `errors`, `value`, `dump`, `messages`, `syntax`, `env`, `registry`, `eval`, `patterns`. Any leaf may touch it, but each change is shared by every leaf, so keep it small. A core change that breaks a landed leaf is a regression |
| `src/lexer/` | lexer | L02-lexer |
| `src/parser/` | parser | L03-parser |
| `src/eval/` | eval | the language: each construct's parse functions and evaluators in one file |
| `src/builtins/` | builtins | the library |
| `src/index.js`, `src/compile.js`, `src/modules.js`, `src/api/` | api | L01-api |

**Each leaf owns:**

- its main file;
- a private directory beside it, named after the file without `.js` (for example `src/eval/reduce/**`), for any helper
  files, imported from the main file;
- `test/<leaf id>*.js` and `docs/leaves/<leaf id>.md`.

Nothing else. In particular, never `src/modules.js`: a new file of yours is imported from your own main file.

**Shared exports.** A leaf exports these for the leaves below it, and they belong to the exporter. Keep the
signatures.

- `parseTemplate(p, token, wrap)` and `renderText(value)` (L04-basics);
- `parseBinder(p)` (L05-vars);
- `paramScope(scope, params)` (L12-call): the compile-time scope a def's body is parsed in, `scope` with each
  parameter of `params` (`'f'` or `'$x'`, as in `FuncDef`) bound as a filter of arity 0, and a `$x` one as the
  variable `$x` too. L16-def parses each def body under it, and L12 compiles a jq-source builtin's body under it;
- `indexValue(value, key)` and `sliceValue(value, from, to)` (L06-access);
- `entriesOf(value)` (L07-iterate);
- `add`, `subtract`, `negate` (L09-additive);
- `multiply`, `divide`, `modulo` (L10-multiplicative);
- `compare(a, b)` and `equals(a, b)` (L11-compare);
- `getPath(value, path)` and `pathsOf(node, value, env)` (L26-paths);
- `setPath(value, path, x)` and `deletePaths(value, paths)` (L28-setpath-del);
- `matches(input, regex, flags, testOnly)` (L70-regex).

## Leaves

**Weight** is the leaf's value, by size and difficulty, and is what a landing earns. **Parents** must have landed
before the leaf's pull request: each leaf's cases need its parents. **Wave** is when the leaf's hidden cases are
posted: wave 1 first, later waves as new versions of the case store. A leaf whose wave is not posted yet cannot pass.
Every file named here is a stub in the seed.

### Wave 1: the core pipeline and the core builtins

| Leaf | Weight | Layer | Parents | Group | Main file | Registers |
|---|---|---|---|---|---|---|
| **L01-api** jq(filter, input), compile then run, the iterator, the value import | 1 | api | - | G01 | `src/index.js`, `src/compile.js`, `src/modules.js` | the public API |
| **L02-lexer** every token, string escapes and interpolation, comments | 2 | lexer | - | G01 | `src/lexer/lexer.js` | exports `tokenize(text)` |
| **L03-parser** the Pratt loop, binding powers, statements, suffixes, `Binary`, compile-time scope | 3 | parser | - | G01 | `src/parser/parser.js` | exports `parseProgram(tokens, scope)` |
| **L04-basics** `.`, `\|`, `,`, parentheses, number and string literals, interpolation | 2 | eval | - | G01 | `src/eval/basics.js` | prefix `.` `number` `string` `(`; infix `\|` `,`; nodes Identity, Literal, Pipe, Comma, Template |
| **L05-vars** `$name`, `E as $name \| Q`, the unbound-name error | 2 | eval | L04 | - | `src/eval/variables.js` | prefix `binding`; infix `as`; nodes Var, Bind |
| **L06-access** `.foo`, `."foo"`, `.[e]`, slices on arrays, strings and null, each optional with a `?` straight after it (`.foo?`) | 5 | eval | L04 | - | `src/eval/access.js` | prefix `field`; postfix `field` `[` `dotstring`; nodes Index, Slice |
| **L07-iterate** `.[]` and `.[]?` over arrays and objects | 2 | eval | L04 | - | `src/eval/iterate.js` | postfix `[]`; node Iterate |
| **L08-collections** `[...]` and `{...}` with every key form | 3 | eval | L05, L06 | - | `src/eval/collections.js` | prefix `[` `{`; nodes ArrayCons, ObjectCons |
| **L09-additive** `+`, `-`, unary minus over every pair of types | 3 | eval | L06 | - | `src/eval/additive.js` | prefix `-`; node Negate; operators `+` `-` |
| **L10-multiplicative** `*`, `/`, `%`: repetition, string division, deep merge | 3 | eval | L06 | - | `src/eval/multiplicative.js` | operators `*` `/` `%` |
| **L11-compare** `==` `!=` `<` `<=` `>` `>=`, jq's total order | 3 | eval | L06 | - | `src/eval/compare.js` | operators `==` `!=` `<` `<=` `>` `>=` |
| **L12-call** calls, `true`/`false`/`null`, arity resolution, the builtin conventions | 3 | eval | L04 | - | `src/eval/call.js` | prefix `ident`; node Call; builtins empty/0 not/0; exports `paramScope` |
| **L13-logic** `and`, `or` and their short-circuit | 2 | eval | L12 | - | `src/eval/logic.js` | infix `and` `or`; nodes And, Or |
| **L14-if** `if`/`elif`/`else`/`end`, the optional else | 2 | eval | L12 | - | `src/eval/conditional.js` | prefix `if`; node If |
| **L15-try** `try`, `try ... catch`, postfix `?`, `error`, `error(m)` | 3 | eval | L12, L06 | - | `src/eval/try.js` | prefix `try`; postfix `?`; node Try; builtins error/0 error/1 |
| **L16-def** `def`, filter and `$` params, closures, recursion, overloading; a def the program never reaches is not name-checked (`def f: $x; 1` gives 1) | 5 | eval | L12, L05, L14, L11, L09 | - | `src/eval/define.js` | statement `def`; node FuncDef |
| **L17-reduce** `reduce SOURCE as $x (INIT; UPDATE)`; each INIT output after the first runs SOURCE on null (`reduce .[] as $x ((0, 10); . + $x)` on `[1,2]` gives 3, then raises `Cannot iterate over null (null)`) | 3 | eval | L05, L07, L09 | - | `src/eval/reduce.js` | prefix `reduce`; node Reduce |
| **L18-type-length** type, length, utf8bytelength | 2 | builtins | L12 | - | `src/builtins/type-length.js` | builtins type/0 length/0 utf8bytelength/0 |
| **L19-keys-has** keys, keys_unsorted, has, in | 2 | builtins | L12 | - | `src/builtins/keys-has.js` | builtins keys/0 keys_unsorted/0 has/1 in/1 |
| **L20-map-select** map, select and the type selectors | 2 | builtins | L12, L11 | - | `src/builtins/map-select.js` | builtins map/1 select/1 arrays objects iterables booleans numbers strings nulls values scalars (/0) |

### Wave 2: the rest of the language and the core library

| Leaf | Weight | Layer | Parents | Group | Main file | Registers |
|---|---|---|---|---|---|---|
| **L21-alternative** `a // b` | 2 | eval | L12 | - | `src/eval/alternative.js` | infix `//`; node Alternative |
| **L22-foreach** `foreach`, three- and two-part | 3 | eval | L17 | - | `src/eval/foreach.js` | prefix `foreach`; node Foreach |
| **L23-label-break** `label $name \| Q`, `break $name` | 2 | eval | L12, L07 | - | `src/eval/label.js` | statement `label`; prefix `break`; nodes Label, Break |
| **L24-destructure** array and object patterns | 3 | eval | L05, L08, L17 | - | `src/eval/patterns.js` | pattern `[` `{`; patterns ArrayPattern, ObjectPattern |
| **L25-destructure-alt** `?//` alternatives | 2 | eval | L24, L15 | - | `src/eval/pattern-alternatives.js` | pattern `?//`; Alternatives |
| **L26-paths** path(f), getpath, paths; path mode of the basics, access, calls, `as`, def | 5 | eval | L06, L07, L16, L08 | - | `src/eval/paths.js` | paths of Identity Pipe Comma Index Slice Iterate Call FuncDef Bind; builtins path/1 getpath/1 paths/0 paths/1 |
| **L27-paths-control** path mode through if, `//`, try, reduce, foreach, label | 3 | eval | L26, L14, L15, L21, L22, L23 | - | `src/eval/paths-control.js` | paths of If Alternative Try Reduce Foreach Label |
| **L28-setpath-del** setpath, delpaths, del, pick | 3 | eval | L26 | - | `src/eval/setpath.js` | builtins setpath/2 delpaths/1 del/1 pick/1 |
| **L29-update** `\|=` (an empty update deletes), map_values | 5 | eval | L28 | - | `src/eval/update.js` | infix `\|=`; node Update; builtin map_values/1 |
| **L30-assign** `a = b` | 2 | eval | L28 | - | `src/eval/assign.js` | infix `=`; node Assign |
| **L31-update-ops** `+=` `-=` `*=` `/=` `%=` `//=` | 3 | eval | L29, L10, L21 | - | `src/eval/update-ops.js` | infix `+=` ... `//=`; node UpdateOp |
| **L32-recurse** `..`, recurse/0/1/2, in path mode | 2 | builtins | L26 | - | `src/builtins/recurse.js` | prefix `..`; builtins recurse/0 recurse/1 recurse/2 |
| **L33-add-any-all** add, add(f), any, all (each 0/1/2) | 3 | builtins | L12, L09, L07 | - | `src/builtins/add-any-all.js` | builtins add/0/1 any/0/1/2 all/0/1/2 |
| **L34-range** range/1/2/3 | 2 | builtins | L12, L08 | - | `src/builtins/range.js` | builtins range/1 range/2 range/3 |
| **L35-limit-skip** limit, skip, in path mode | 2 | builtins | L26 | - | `src/builtins/limit-skip.js` | builtins limit/2 skip/2 |
| **L36-first-last** first, last, nth, isempty, in path mode | 3 | builtins | L26 | - | `src/builtins/first-last.js` | builtins first/0/1 last/0/1 nth/1/2 isempty/1 |
| **L37-loops** while, until, repeat | 2 | builtins | L12, L11, L09 | - | `src/builtins/loops.js` | builtins while/2 until/2 repeat/1 |
| **L38-entries** to_entries, from_entries | 2 | builtins | L19, L08 | G02 | `src/builtins/entries.js` | builtins to_entries/0 from_entries/0 |
| **L39-with-entries** with_entries | 1 | builtins | L19, L08 | G02 | `src/builtins/with-entries.js` | builtin with_entries/1 |
| **L40-sort** sort, sort_by | 2 | builtins | L11, L12 | G03 | `src/builtins/sort.js` | builtins sort/0 sort_by/1 |
| **L41-group-by** group_by | 1 | builtins | L11, L12 | G03 | `src/builtins/group-by.js` | builtin group_by/1 |
| **L42-unique** unique, unique_by | 1 | builtins | L11, L12 | G03 | `src/builtins/unique.js` | builtins unique/0 unique_by/1 |
| **L43-min-max** min, max, min_by, max_by | 1 | builtins | L11, L12 | G03 | `src/builtins/min-max.js` | builtins min/0 max/0 min_by/1 max_by/1 |
| **L44-contains** contains | 2 | builtins | L12, L08 | G04 | `src/builtins/contains.js` | builtin contains/1 |
| **L45-inside** inside | 1 | builtins | L12, L08 | G04 | `src/builtins/inside.js` | builtin inside/1 |
| **L46-indices** indices | 2 | builtins | L12, L06 | G05 | `src/builtins/indices.js` | builtin indices/1 |
| **L47-index-rindex** index, rindex | 1 | builtins | L12, L06 | G05 | `src/builtins/index-rindex.js` | builtins index/1 rindex/1 |
| **L48-convert** tostring, tojson, tonumber, toboolean | 3 | builtins | L12, L08 | - | `src/builtins/convert.js` | builtins tostring/0 tojson/0 tonumber/0 toboolean/0 |
| **L49-fromjson** fromjson, jq's JSON parser and its messages | 3 | builtins | L12, L15 | - | `src/builtins/fromjson.js` | builtin fromjson/0 |
| **L50-affixes** startswith, endswith, ltrimstr, rtrimstr, trimstr | 2 | builtins | L12, L15 | - | `src/builtins/affixes.js` | builtins startswith/1 endswith/1 ltrimstr/1 rtrimstr/1 trimstr/1 |
| **L51-trim** trim, ltrim, rtrim | 2 | builtins | L12, L15 | - | `src/builtins/trim.js` | builtins trim/0 ltrim/0 rtrim/0 |
| **L52-explode-implode** explode, implode | 2 | builtins | L12, L15 | G06 | `src/builtins/explode-implode.js` | builtins explode/0 implode/0 |
| **L53-ascii-case** ascii_downcase, ascii_upcase | 1 | builtins | L12, L15 | G06 | `src/builtins/ascii-case.js` | builtins ascii_downcase/0 ascii_upcase/0 |
| **L54-split-join** split(s), join(s) | 3 | builtins | L12, L15 | - | `src/builtins/split-join.js` | builtins split/1 join/1 |
| **L55-flatten-reverse** flatten, flatten(d), reverse | 2 | builtins | L12, L15 | - | `src/builtins/flatten-reverse.js` | builtins flatten/0/1 reverse/0 |
| **L56-walk** walk | 2 | builtins | L12, L08 | - | `src/builtins/walk.js` | builtin walk/1 |
| **L57-formats** `@name`, `@name "..."`, format(f), @text @json @html @uri @urid | 3 | eval | L12, L15 | - | `src/eval/formats.js` | prefix `format`; node Format; builtin format/1; formats text json html uri urid |

### Wave 3: the wider library

| Leaf | Weight | Layer | Parents | Group | Main file | Registers |
|---|---|---|---|---|---|---|
| **L58-formats-tabular** @csv, @tsv, @sh | 2 | builtins | L57 | - | `src/builtins/formats-tabular.js` | formats csv tsv sh |
| **L59-base64** @base64, @base64d, @base32, @base32d | 3 | builtins | L57 | - | `src/builtins/base64.js` | formats base64 base64d base32 base32d |
| **L60-transpose-combinations** transpose, combinations/0/1 | 2 | builtins | L12, L08 | - | `src/builtins/transpose-combinations.js` | builtins transpose/0 combinations/0/1 |
| **L61-bsearch** bsearch | 2 | builtins | L11, L12 | - | `src/builtins/bsearch.js` | builtin bsearch/1 |
| **L62-ieee** infinite, nan, isinfinite, isnan, isnormal | 1 | builtins | L12, L10 | G07 | `src/builtins/ieee.js` | builtins infinite nan isinfinite isnan isnormal (/0) |
| **L63-finites** isfinite, finites, normals | 1 | builtins | L12, L10 | G07 | `src/builtins/finites.js` | builtins isfinite finites normals (/0) |
| **L64-math-rounding** floor ceil round trunc rint nearbyint fabs sqrt cbrt abs | 2 | builtins | L12, L15 | - | `src/builtins/math-rounding.js` | those builtins (/0) |
| **L65-math-elementary** exp, log and trigonometric families | 3 | builtins | L12, L15 | - | `src/builtins/math-elementary.js` | exp exp2 exp10 expm1 log log2 log10 log1p sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh (/0) |
| **L66-math-binary** pow atan2 fmin fmax fmod hypot copysign fdim drem nextafter nexttoward remainder, fma | 3 | builtins | L12, L15 | - | `src/builtins/math-binary.js` | those (/2), fma/3 |
| **L67-math-decompose** frexp modf ldexp scalb scalbln logb significand | 3 | builtins | L12, L15 | - | `src/builtins/math-decompose.js` | frexp/0 modf/0 ldexp/2 scalb/2 scalbln/2 logb/0 significand/0 |
| **L68-math-gamma** gamma lgamma tgamma lgamma_r erf erfc | 3 | builtins | L12, L15 | - | `src/builtins/math-gamma.js` | those (/0) |
| **L69-math-bessel** j0 j1 y0 y1 jn yn | 3 | builtins | L12, L15 | - | `src/builtins/math-bessel.js` | j0 j1 y0 y1 (/0), jn/2 yn/2 |
| **L70-regex** test, match over the Oniguruma subset, code point offsets | 8 | builtins | L12, L15, L08 | - | `src/builtins/regex.js` | builtins test/1/2 match/1/2 |
| **L71-capture-scan** capture, scan | 3 | builtins | L70 | - | `src/builtins/capture-scan.js` | builtins capture/1/2 scan/1/2 |
| **L72-split-regex** split(re; flags), splits | 3 | builtins | L70 | - | `src/builtins/split-regex.js` | builtins split/2 splits/1/2 |
| **L73-sub-gsub** sub, gsub | 5 | builtins | L70 | - | `src/builtins/sub-gsub.js` | builtins sub/2/3 gsub/2/3 |
| **L74-time-parts** gmtime, mktime | 3 | builtins | L12, L15 | - | `src/builtins/time-parts.js` | builtins gmtime/0 mktime/0 |
| **L75-strftime** strftime, todate, todateiso8601 | 3 | builtins | L74 | - | `src/builtins/strftime.js` | builtins strftime/1 todate/0 todateiso8601/0 |
| **L76-strptime** strptime, fromdate, fromdateiso8601 | 5 | builtins | L74 | - | `src/builtins/strptime.js` | builtins strptime/1 fromdate/0 fromdateiso8601/0 |
| **L77-streams** tostream, fromstream, truncate_stream | 3 | builtins | L26, L22 | - | `src/builtins/streams.js` | builtins tostream/0 fromstream/1 truncate_stream/1 |
| **L78-sql** INDEX, IN, JOIN | 3 | builtins | L12, L08, L07 | - | `src/builtins/sql.js` | builtins INDEX/1/2 IN/1/2 JOIN/2/3/4 |
| **L79-introspection** builtins, have_decnum, have_literal_numbers | 2 | builtins | L12 | - | `src/builtins/introspection.js` | builtins builtins/0 have_decnum/0 have_literal_numbers/0 |
| **L80-debug** debug, debug(msgs), stderr: the input passed on, nothing written | 2 | builtins | L12, L15 | - | `src/builtins/debug.js` | builtins debug/0 debug/1 stderr/0 |

### Claim groups

A **claim group** binds leaves that only make sense together, usually because jq defines one through another. A group
lands whole, in one pull request, and is credited once as `group:<id>` at the sum of its weights. A pull request that
completes only part of a group is refused.

| Group | Leaves | Weight |
|---|---|---|
| **G01-pipeline** jq() over the lexer, the parser and the basic filters: the first landing, whose cases are basic filters | L01, L02, L03, L04 | 8 |
| **G02-entries** with_entries is defined through to_entries and from_entries | L38, L39 | 3 |
| **G03-sorting** one order, one `_by` convention | L40, L41, L42, L43 | 5 |
| **G04-contains** inside is contains turned round | L44, L45 | 3 |
| **G05-indices** index and rindex are defined through indices | L46, L47 | 3 |
| **G06-codepoints** the case maps are defined through explode and implode | L52, L53 | 3 |
| **G07-ieee** isfinite, finites and normals are defined through the predicates | L62, L63 | 2 |

**Ownership.** Each piece of syntax, each node kind, each operator and each builtin belongs to exactly one leaf: the
leaf whose cases exercise it. If your leaf needs something a parent exports, import it. If a parent's code is wrong,
that is the parent's bug: it fails the parent's own cases, and the fix is a pull request on that leaf.

## What a pull request must meet

A pull request for one leaf (or one claim group) is checked in two stages. First the head with your files laid over it
runs every hidden case through `jq(filter, input)`. Then a second, separate stage judges the outcome from the recorded
results and the house's expected digests. No model or person judges a pull request; every rule below is mechanical,
and every check is recorded.

1. **It adds a whole leaf.** Every hidden case of your leaf passes, where before not all of them did.
   - If no leaf newly passes, it is refused: `not_reproduced` when nothing new passes at all, `test_failed` when a leaf
     only partly passes.
   - A leaf's cases test its construct end to end through `jq()`, every error message letter for letter (the value
     `try F catch .` sees), compile errors against a near-twin program that compiles, and inputs of every type, not
     just the ones the manual shows.
2. **Exactly one.** Exactly one ungrouped leaf, or exactly one whole claim group, newly passes. Two at once is refused
   `not_isolated`: land them in separate pull requests.
3. **Worth the threshold.** Its weight is at least the value threshold (2). Every leaf and group in this design meets
   it.
4. **On landed parents.** Every parent of your leaf has landed. If one has not, it is refused `out_of_scope`.
5. **In your files.** Every file you send is in your leaf's (or group's) owned paths or in `src/core/**`. Any other
   file is refused `out_of_scope`. Allowed paths are `src/**/*.js`, `test/**/*.js` and `docs/leaves/*.md`, at most 24
   files.
6. **No regression.** Every hidden case that passes on the head still passes with your files, including the
   composition cases that mix landed leaves. Breaking one is refused `wrong_output`.
7. **The quality gate.** The gate runs over the merged tree as data, with the house's own configuration. Failing it is
   refused `policy_violation`.
   - **ESLint** applies `@eslint/js` recommended, plus these rules:
     - function `complexity` at most 20, and at most 300 lines a file;
     - `no-undef` with no globals declared (ES builtins only: no node or browser globals);
     - unused variables are errors, though arguments starting with `_` are allowed;
     - inline `eslint-` comments are ignored and reported, and an unused directive is an error;
     - no `@ts-` comment of any kind;
     - **warnings fail too**.
   - **In `src/`:**
     - only relative imports (`./`, `../`): no `node:` builtin, no package;
     - no dynamic `import()` and no `import.meta`;
     - no string, template or regular-expression literal over 1 KiB;
     - none of these globals: `process`, `globalThis`, `global`, `self`, `window`, `eval`, `Function`, `Worker`,
       `SharedWorker`, `WebAssembly`, `atob`, `btoa`, `Buffer`, `require`, `module`, `exports`, `__dirname`,
       `__filename`, `fetch`, `XMLHttpRequest` and `Reflect`;
     - no constructor or prototype reflection: none of `constructor`, `__proto__`, `__defineGetter__`,
       `__defineSetter__`, `__lookupGetter__`, `__lookupSetter__`, `getPrototypeOf`, `setPrototypeOf`,
       `getOwnPropertyDescriptor`, `getOwnPropertyDescriptors` and `getOwnPropertyNames` as a member name
       (`x.constructor`), a destructured key, or a string or template literal (`x['constructor']`). Any constructor
       leads to `Function`. A class's own `constructor() {}` is allowed, and so is `{ __proto__: null }`;
     - these bans are a code-quality rule, not a sandbox. The gate reads text, so it cannot see a key built at run
       time (`x['con' + 'structor']`). The trust boundary is the check itself, which never runs your code and holds
       the expected outputs.
   - **dependency-cruiser**, over all of `src/`:
     - the layer order above;
     - no import cycle;
     - no orphan module;
     - every module reachable from `src/index.js`;
     - nothing imported from outside `src/`;
     - every import resolvable.
   - **jscpd**: once your files add 20 or more new lines, at most 3% of the new lines may sit in duplicated blocks.
   - Coverage and mutation scores are recorded for audit only. They never decide.

When all of this holds, the pull request is **accepted**. The credit is `leaf:<id>` (or `group:<id>`), at the leaf's
weight. The first valid pull request for a leaf takes it.

**Do not special-case tests; every check is recorded.** A lookup table of inputs, a branch on a filter's text, or code
that reads the case files is not an implementation. It fails the cases you did not see, and the record of it stays.

## Out of scope, and where this design parts from jq

**Never in any wave's hidden cases:**

- modules (`import`, `include`, `module`, `modulemeta`, `get_search_list`, `get_prog_origin`, `get_jq_origin`);
- the environment and the process: `$ENV`, `env`, `input`, `inputs`, `input_filename`, `input_line_number`, `$__loc__`,
  `$__prog_args`, `halt`, `halt_error`;
- the clock and the local time zone: `now`, `localtime`, `strflocaltime`;
- named arguments and every command-line option.

These names have no leaf here. A program that uses them is not cased.

**Where a JavaScript clone parts from jq-1.8.2, and the cases never look:**

- **Number literal text.** jq keeps a literal's original text: `1.000`, `1E+21`, an integer of 30 digits. This design
  has doubles only, and its number text is `src/core/dump.js`'s. No case turns into text a number whose jq text differs
  from that, whether through `tojson`, `tostring`, interpolation, formats or error messages.
- **The literal `-0`**: jq prints the literal `-0` as `0` but an input `-0` as `-0`.
- **The key order of integer-like keys** (see [Values](#values)).
- **Strings compared by identity in path mode** (`identical` compares strings by content; jq compares them by
  reference).
- **Recursion and nesting depth.** Cases stay within a few hundred levels; JavaScript's stack is not jq's.
- **The regular-expression engine.** jq uses Oniguruma. The cases keep to the subset the manual documents and that
  can be written over JavaScript's `RegExp` with code point offsets. Messages for an invalid regular expression are
  never compared.
- **Math beyond IEEE basics.** A case of a math builtin is posted only when its expected value is reproducible in
  JavaScript (the house's own reference passes it), so a last-bit difference between libm and V8 never decides.

jq's manual (jqlang.org/manual/v1.8) and its source at tag `jq-1.8.2` are the reference for everything else.
`tests/jq.test` there, converted into `examples/`, shows the case shape (examples are public and not scored). Porting
from gojq or jaq is allowed only if you keep their MIT copyright and permission notice with the ported code. Both
differ from jq-1.8.2 in documented places, and the hidden cases visit those places.
