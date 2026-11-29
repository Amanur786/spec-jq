// L49-fromjson: the builtin fromjson/0, jq-1.8.2's f_json_parse (src/builtin.c) over jv_parse_sized (src/jv_parse.c).
// Its row is in DESIGN.md "Leaves".
//
// A string's text must hold exactly one JSON value, read as jq reads it: nan, NaN, Infinity and their kin are numbers
// (decNumber's syntax), a lone low surrogate escape is U+FFFD, a UTF-8 byte order mark at the start is skipped, and
// nesting deeper than jq's limit is refused (fromjson/parser.js). Every failure is a JqError whose message is jq's,
// `<message> (while parsing '<text>')`, the text cut at its first NUL as C's `%.*s` writes it. Anything but a string
// raises `<type> (<value>) only strings can be parsed`.

import { JqError } from '../core/errors.js';
import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { parseText } from './fromjson/parser.js';
import { readNumber } from './fromjson/text.js';

export { readNumber };

/**
 * The jq value of the JSON text `text`, as fromjson reads it, or the JqError jq raises for it. `number(token)` reads a
 * numeric token's text (readNumber, a double, by default) and answers undefined when the token is no number.
 */
export function parseJson(text, number = readNumber) {
  const result = parseText(text, number);
  if (result.error === undefined) return result.value;
  const nul = text.indexOf('\0');
  throw new JqError(`${result.error} (while parsing '${nul < 0 ? text : text.slice(0, nul)}')`);
}

function fromjson(input) {
  if (typeof input !== 'string') throw typeError(input, 'only strings can be parsed');
  return parseJson(input);
}

defineBuiltin({ name: 'fromjson', arity: 0, fn: fromjson });
