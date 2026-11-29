// L58-formats-tabular: @csv, @tsv and @sh formats.

import { dump } from '../core/dump.js';
import { typeError } from '../core/messages.js';
import { defineFormat } from '../core/registry.js';

const TSV_ESCAPES = {
  '\u0000': '\\0',
  '\t': '\\t',
  '\r': '\\r',
  '\n': '\\n',
  '\\': '\\\\',
};

function escapeByMap(text, table) {
  let out = '';
  for (const ch of text) {
    out += table[ch] ?? ch;
  }
  return out;
}

function formatTabularRow(input, sep, quote, table, notArrayMsg) {
  if (!Array.isArray(input)) throw typeError(input, notArrayMsg);
  const cells = [];
  for (const item of input) {
    if (item === null) {
      cells.push('');
    } else if (typeof item === 'boolean') {
      cells.push(dump(item));
    } else if (typeof item === 'number') {
      cells.push(Number.isNaN(item) ? '' : dump(item));
    } else if (typeof item === 'string') {
      cells.push(`${quote}${escapeByMap(item, table)}${quote}`);
    } else {
      throw typeError(item, 'is not valid in a csv row');
    }
  }
  return cells.join(sep);
}

const CSV_ESCAPES = { '\u0000': '\\0', '"': '""' };
const SH_ESCAPES = { '\u0000': '\\0', "'": "'\\''" };

function formatCsv(input) {
  return formatTabularRow(input, ',', '"', CSV_ESCAPES, 'cannot be csv-formatted, only array');
}

function formatTsv(input) {
  return formatTabularRow(input, '\t', '', TSV_ESCAPES, 'cannot be tsv-formatted, only array');
}

function formatSh(input) {
  const items = Array.isArray(input) ? input : [input];
  const tokens = [];
  for (const item of items) {
    if (item === null || typeof item === 'boolean' || typeof item === 'number') {
      tokens.push(dump(item));
    } else if (typeof item === 'string') {
      tokens.push(`'${escapeByMap(item, SH_ESCAPES)}'`);
    } else {
      throw typeError(item, 'can not be escaped for shell');
    }
  }
  return tokens.join(' ');
}

defineFormat('csv', formatCsv);
defineFormat('tsv', formatTsv);
defineFormat('sh', formatSh);
