// The language's fixed vocabulary, as data every syntax leaf shares (DESIGN.md "Tokens" and "The parser"): the token
// kinds, the keywords, the punctuation, and the binding powers of jq-1.8.2's grammar (src/parser.y's %precedence
// lines). The lexer makes tokens of this vocabulary; the parser core reads the binding powers; a leaf registers its
// syntax under the keys tokenKey() gives.
//
// A token is {type, value, start, line}: `start` the offset of its first character in the program text, `line` its
// 1-based line. Its type and value:
//
//   punct     value: the text, one of PUNCTUATION                 keyword   value: the word, one of KEYWORDS
//   ident     value: the name (`a::b` kept whole)                 field     value: the name of `.name`, no dot
//   binding   value: the name of `$name`, no `$`                  format    value: the name of `@name`, no `@`
//   number    value: the double                                   eof       value: null, the last token
//   string    value: its parts, an array of strings and token arrays, each token array one `\(...)` interpolation's
//             tokens ending with its own eof token; a string with no interpolation has the one part [text]
//
// A number token also carries `text`: its characters exactly as written (`1.000`, `1e3`, `.5`), which wave 4's
// literal leaf reads (DESIGN.md "Wave 4: conformance"). No output of jq() shows it, so core enforces it instead:
// core/registry.js registers the `prefix number` parse function behind guardNumberToken, and a number token without
// its text stops the compile, so a lexer that leaves it out fails every wave-1 case that writes a number.

/** The words the lexer makes keyword tokens of (a `.word` field or an object key may still spell one). */
export const KEYWORDS = new Set([
  '$__loc__', 'and', 'as', 'break', 'catch', 'def', 'elif', 'else', 'end', 'foreach', 'if', 'import', 'include',
  'label', 'module', 'or', 'reduce', 'then', 'try',
]);

/** Every punctuation token, longest first: the lexer takes the first that matches. */
export const PUNCTUATION = [
  '?//', '//=', '|=', '+=', '-=', '*=', '/=', '%=', '==', '!=', '<=', '>=', '//', '..',
  '.', '?', '=', ';', ',', ':', '|', '+', '-', '*', '/', '%', '$', '<', '>', '[', ']', '{', '}', '(', ')',
];

/**
 * The infix operators: binding power (higher binds tighter) and associativity (`none`: a second operator of the same
 * power next to it is a compile error). `as` is the binder `Expr as Patterns | Query`: its left side stops at `,` and
 * `|`, and its body runs to the end of the enclosing query.
 */
export const BINDING_POWER = Object.freeze({
  '|': { bp: 10, assoc: 'right' },
  ',': { bp: 20, assoc: 'left' },
  as: { bp: 25, assoc: 'right' },
  '//': { bp: 30, assoc: 'right' },
  '=': { bp: 40, assoc: 'none' },
  '|=': { bp: 40, assoc: 'none' },
  '+=': { bp: 40, assoc: 'none' },
  '-=': { bp: 40, assoc: 'none' },
  '*=': { bp: 40, assoc: 'none' },
  '/=': { bp: 40, assoc: 'none' },
  '%=': { bp: 40, assoc: 'none' },
  '//=': { bp: 40, assoc: 'none' },
  or: { bp: 50, assoc: 'left' },
  and: { bp: 60, assoc: 'left' },
  '==': { bp: 70, assoc: 'none' },
  '!=': { bp: 70, assoc: 'none' },
  '<': { bp: 70, assoc: 'none' },
  '<=': { bp: 70, assoc: 'none' },
  '>': { bp: 70, assoc: 'none' },
  '>=': { bp: 70, assoc: 'none' },
  '+': { bp: 80, assoc: 'left' },
  '-': { bp: 80, assoc: 'left' },
  '*': { bp: 90, assoc: 'left' },
  '/': { bp: 90, assoc: 'left' },
  '%': { bp: 90, assoc: 'left' },
});

/** Above every infix operator: the power of a term with its postfix suffixes (the operand of `try`, `catch`, `-`). */
export const POSTFIX_POWER = 100;

/** The highest power a query-level statement (`def`, `label`) may start at: an operand of `|` or `,`. */
export const STATEMENT_POWER = 20;

/** The infix operators the parser core itself makes Binary nodes of ({kind: 'Binary', op, left, right}). */
export const BINARY_OPERATORS = new Set(['+', '-', '*', '/', '%', '==', '!=', '<', '<=', '>', '>=']);

/** A number token's `text`: jq-1.8.2's number literal (src/lexer.l), its characters exactly as written. */
export const NUMBER_TEXT = /^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;

/**
 * `parse`, the `prefix number` parse function, behind the check that its token carries its `text` (a string of
 * NUMBER_TEXT). core/registry.js registers that entry only through this, so every number literal of every program
 * passes the check, a refinement of the entry included; a token without it is a wiring bug, thrown as a plain Error.
 */
export function guardNumberToken(parse) {
  return (p, token) => {
    if (typeof token.text !== 'string' || !NUMBER_TEXT.test(token.text)) {
      throw new Error(`spec-jq: a number token must carry its text, its characters as written (DESIGN.md "Tokens"), not ${String(token.text)}`);
    }
    return parse(p, token);
  };
}

/** The key a token's syntax is registered under: its text for punctuation and keywords, else its type. */
export function tokenKey(token) {
  return token.type === 'punct' || token.type === 'keyword' ? token.value : token.type;
}
