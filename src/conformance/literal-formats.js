// L86-literal-formats: @csv, @tsv, @sh, @html, @uri, @base64 and join(s) write a LiteralNumber by its text,
// bare or before an interpolated string, delegating non-literal formatting to the underlying formats/builtin.

import { dump } from '../core/dump.js';
import { JqError } from '../core/errors.js';
import { holdsLiterals, isLiteral, plain } from '../core/literal.js';
import { describe, typeError } from '../core/messages.js';
import { refine } from '../core/registry.js';
import { isObject, newObject } from '../core/value.js';

function toTextOrDump(value) {
  return typeof value === 'string' ? value : dump(value);
}

function refineTabular(name, sep) {
  refine('format', name, (prev) => (value) => {
    if (!Array.isArray(value)) throw typeError(value, `cannot be ${name}-formatted, only array`);
    return value
      .map((cell) => {
        if (Array.isArray(cell) || isObject(cell)) throw typeError(cell, 'is not valid in a csv row');
        return isLiteral(cell) ? cell.text : prev([cell]);
      })
      .join(sep);
  });
}

refineTabular('csv', ',');
refineTabular('tsv', '\t');

refine('format', 'sh', (prev) => (value) => {
  if (isLiteral(value)) return value.text;
  if (isObject(value)) throw typeError(value, 'can not be escaped for shell');
  if (!Array.isArray(value)) return prev(value);
  return value
    .map((cell) => {
      if (Array.isArray(cell) || isObject(cell)) throw typeError(cell, 'can not be escaped for shell');
      return isLiteral(cell) ? cell.text : prev(cell);
    })
    .join(' ');
});

for (const fmt of ['html', 'uri', 'base64']) {
  refine('format', fmt, (prev) => (value) => prev(toTextOrDump(value)));
}

function runJoin(entry, items, mapped, sep) {
  try {
    return entry.fn(mapped, sep);
  } catch (err) {
    const bad = typeof sep === 'string' ? items.find(holdsLiterals) : undefined;
    if (bad !== undefined && err instanceof JqError && typeof err.value === 'string') {
      const plainSuffix = ` and ${describe(plain(bad))} cannot be added`;
      if (err.value.endsWith(plainSuffix)) {
        const prefix = err.value.slice(0, err.value.length - plainSuffix.length);
        throw new JqError(`${prefix} and ${describe(bad)} cannot be added`);
      }
    }
    throw err;
  }
}

refine('builtin', 'join/1', (entry) => ({
  ...entry,
  fn: (input, sep) => {
    if (Array.isArray(input)) {
      return runJoin(entry, input, input.map((v) => (isLiteral(v) ? v.text : plain(v))), sep);
    }
    if (isObject(input)) {
      const items = Object.values(input);
      const mapped = newObject();
      for (const k of Object.keys(input)) {
        const v = input[k];
        mapped[k] = isLiteral(v) ? v.text : plain(v);
      }
      return runJoin(entry, items, mapped, sep);
    }
    throw new JqError(`Cannot iterate over ${describe(input)}`);
  },
}));
