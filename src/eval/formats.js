// L57-formats: `@name`, `@name "...\(e)..."`, the builtin format(f), and the formats @text, @json, @html, @uri and
// @urid (DESIGN.md "Leaves"), after jq-1.8.2's gen_format (src/compile.c) and f_format (src/builtin.c), MIT licence.
// Node Format. Exports applyFormat.
//
// A bare `@name` is a Format node; `@name "..."` is a Template whose every interpolation is piped into one, its literal
// text left alone. A name is looked up when it runs, so an unknown one is a runtime error, and `@foo "text"`, which
// never runs it, is none. In jq `@name` is the call format("name"): where the program defines its own format/1, that
// call is what is parsed here too.

import { dump } from '../core/dump.js';
import { JqError } from '../core/errors.js';
import { typeError } from '../core/messages.js';
import { defineBuiltin, defineFormat, defineNode, defineSyntax, formatOf } from '../core/registry.js';
import { parseTemplate, renderText } from './basics.js';

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&apos;', '"': '&quot;', '\0': '\\0' };

/** applyFormat(name, value): the text of `value` in the format `name`, any jq value; jq's error when it names none. */
export function applyFormat(name, value) {
  if (typeof name !== 'string') throw typeError(name, 'is not a valid format');
  // jq compares names as C strings: one ends at its first NUL.
  const format = formatOf(name.split('\0', 1)[0]);
  if (format === undefined) throw new JqError(`${name} is not a valid format`);
  return format(value);
}

function formatNode(p, name) {
  if (p.scope.getFunc('format', 1) === undefined) return { kind: 'Format', name };
  return { kind: 'Call', name: 'format', args: [{ kind: 'Literal', value: name }] };
}

function parseFormat(p, token) {
  const format = formatNode(p, token.value);
  if (p.peek().type !== 'string') return format;
  return parseTemplate(p, p.next(), (node) => ({ kind: 'Pipe', left: node, right: format }));
}

// A generator, so that an error is raised when its output is asked for, where a `try` around it looks.
function* evaluateFormat(node, input) {
  yield applyFormat(node.name, input);
}

function formatHtml(value) {
  return renderText(value).replace(/[&<>'"\0]/g, (ch) => HTML_ESCAPES[ch]);
}

// encodeURIComponent leaves `!'()*` alone too, which jq encodes: only the unreserved A-Z a-z 0-9 - _ . ~ stay.
function formatUri(value) {
  const percent = (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`;
  return encodeURIComponent(renderText(value)).replace(/[!'()*]/g, percent);
}

// jq decodes as decodeURIComponent does: each `%XX` sequence must be well-formed UTF-8, anything else is kept.
function formatUrid(value) {
  const text = renderText(value);
  try {
    return decodeURIComponent(text);
  } catch {
    throw typeError(text, 'is not a valid uri encoding');
  }
}

defineSyntax('prefix', 'format', parseFormat);
defineNode('Format', evaluateFormat);
defineBuiltin({ name: 'format', arity: 1, fn: (input, name) => applyFormat(name, input) });
defineFormat('text', renderText);
defineFormat('json', dump);
defineFormat('html', formatHtml);
defineFormat('uri', formatUri);
defineFormat('urid', formatUrid);
