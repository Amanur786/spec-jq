// Pattern translation from jq's Oniguruma subset to JavaScript RegExp (ES2025 modifiers + indices).

import { JqError } from '../../core/errors.js';

const POSIX_CLASSES = {
  alnum: '0-9A-Za-z',
  alpha: 'A-Za-z',
  ascii: '\\x00-\\x7F',
  blank: ' \\t',
  cntrl: '\\x00-\\x1F\\x7F',
  digit: '0-9',
  graph: '\\x21-\\x7E',
  lower: 'a-z',
  print: '\\x20-\\x7E',
  punct: '!-/:-@\\[-`{-~',
  space: ' \\t\\n\\r\\f\\v',
  upper: 'A-Z',
  word: '0-9A-Za-z_',
  xdigit: '0-9A-Fa-f',
};

function readCharClass(src, start) {
  let i = start + 1;
  let out = '[';
  if (i < src.length && src[i] === '^') {
    out += '^';
    i += 1;
  }
  if (i < src.length && src[i] === ']') {
    out += '\\]';
    i += 1;
  }
  while (i < src.length && src[i] !== ']') {
    if (src[i] === '\\' && i + 1 < src.length) {
      out += src[i] + src[i + 1];
      i += 2;
      continue;
    }
    if (src[i] === '[' && src[i + 1] === ':') {
      const end = src.indexOf(':]', i + 2);
      if (end !== -1) {
        const mapped = POSIX_CLASSES[src.slice(i + 2, end)];
        if (mapped !== undefined) {
          out += mapped;
          i = end + 2;
          continue;
        }
      }
    }
    out += src[i];
    i += 1;
  }
  if (i < src.length) {
    out += ']';
    i += 1;
  }
  return { text: out, next: i };
}

const VALID_U_ESCAPES = new Set([
  '^', '$', '\\', '.', '*', '+', '?', '(', ')', '[', ']', '{', '}', '|', '/',
  'd', 'D', 's', 'S', 'w', 'W', 'b', 'B', 'p', 'P', 't', 'n', 'r', 'f', 'v', 'c', 'x', 'u', 'k',
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
]);

function readEscape(src, pos, groupNames) {
  const ch = src[pos + 1];
  if (ch === undefined) return { text: '\\', next: pos + 1 };
  if (ch === 'A') return { text: '(?-m:^)', next: pos + 2 };
  if (ch === 'z') return { text: '(?-m:$)', next: pos + 2 };
  if (ch === 'Z') return { text: '(?=\\n?(?-m:$))', next: pos + 2 };
  if (ch === 'k' && src[pos + 2] === '<') {
    const close = src.indexOf('>', pos + 3);
    if (close !== -1) {
      const name = src.slice(pos + 3, close);
      const idx = groupNames.lastIndexOf(name);
      if (idx !== -1) return { text: `\\${idx + 1}`, next: close + 1 };
    }
  }
  if (!VALID_U_ESCAPES.has(ch)) return { text: ch, next: pos + 2 };
  return { text: `\\${ch}`, next: pos + 2 };
}

function parseModifierGroup(src, pos) {
  let i = pos + 2;
  let jsMod = '';
  let neg = false;
  let extDelta = null;
  while (i < src.length && src[i] !== ':' && src[i] !== ')') {
    const c = src[i];
    if (c === '-') {
      if (!neg) {
        neg = true;
        jsMod += '-';
      }
    } else if (c === 'i' || c === 'm' || c === 's') {
      jsMod += c;
    } else if (c === 'x') {
      extDelta = !neg;
    } else {
      return null;
    }
    i += 1;
  }
  if (i >= src.length) return null;
  if (jsMod.endsWith('-')) jsMod = jsMod.slice(0, -1);
  return { jsMod, extDelta, scoped: src[i] === ':', next: i + 1 };
}

function applyModifier(mod, state) {
  if (mod.scoped) {
    state.stack.push({ ext: state.ext, extraClose: 0 });
    if (mod.extDelta !== null) state.ext = mod.extDelta;
    return { text: mod.jsMod ? `(?${mod.jsMod}:` : '(?:', next: mod.next };
  }
  if (mod.extDelta !== null) state.ext = mod.extDelta;
  if (mod.jsMod) {
    state.stack[state.stack.length - 1].extraClose += 1;
    return { text: `(?${mod.jsMod}:`, next: mod.next };
  }
  return { text: '', next: mod.next };
}

function readNamedGroup(src, pos, nameStart, state) {
  const close = src.indexOf('>', nameStart);
  if (close === -1) return null;
  state.groupNames.push(src.slice(nameStart, close));
  state.stack.push({ ext: state.ext, extraClose: 0 });
  return { text: '(', next: close + 1 };
}

function parseGroupOpen(src, pos, state) {
  if (src[pos + 1] !== '?') {
    state.groupNames.push(null);
    state.stack.push({ ext: state.ext, extraClose: 0 });
    return { text: '(', next: pos + 1 };
  }
  const tag = src[pos + 2];
  if (tag === '#') {
    let i = pos + 3;
    while (i < src.length && src[i] !== ')') i += src[i] === '\\' ? 2 : 1;
    return { text: '', next: i < src.length ? i + 1 : i };
  }
  if (tag === ':' || tag === '=' || tag === '!') {
    state.stack.push({ ext: state.ext, extraClose: 0 });
    return { text: src.slice(pos, pos + 3), next: pos + 3 };
  }
  if (tag === '<' && (src[pos + 3] === '=' || src[pos + 3] === '!')) {
    state.stack.push({ ext: state.ext, extraClose: 0 });
    return { text: src.slice(pos, pos + 4), next: pos + 4 };
  }
  if (tag === '<' || (tag === 'P' && src[pos + 3] === '<')) {
    const named = readNamedGroup(src, pos, tag === '<' ? pos + 3 : pos + 4, state);
    if (named !== null) return named;
  }
  const mod = parseModifierGroup(src, pos);
  if (mod !== null) return applyModifier(mod, state);
  state.stack.push({ ext: state.ext, extraClose: 0 });
  return { text: '(', next: pos + 1 };
}

function skipExtendedSpace(src, pos) {
  const ch = src[pos];
  if (ch === '#') {
    let i = pos + 1;
    while (i < src.length && src[i] !== '\n') i += 1;
    return i < src.length ? i + 1 : i;
  }
  if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v') {
    return pos + 1;
  }
  return -1;
}

export function translatePattern(pattern, extended) {
  const state = { groupNames: [], ext: extended, stack: [{ ext: extended, extraClose: 0 }] };
  let out = '';
  let i = 0;
  while (i < pattern.length) {
    if (state.ext) {
      const skipped = skipExtendedSpace(pattern, i);
      if (skipped !== -1) {
        i = skipped;
        continue;
      }
    }
    const ch = pattern[i];
    if (ch === '\\') {
      const esc = readEscape(pattern, i, state.groupNames);
      out += esc.text;
      i = esc.next;
    } else if (ch === '[') {
      const cc = readCharClass(pattern, i);
      out += cc.text;
      i = cc.next;
    } else if (ch === '(') {
      const grp = parseGroupOpen(pattern, i, state);
      out += grp.text;
      i = grp.next;
    } else if (ch === ')') {
      const frame = state.stack.length > 1 ? state.stack.pop() : null;
      if (frame !== null) {
        out += ')'.repeat(frame.extraClose);
        state.ext = frame.ext;
      }
      out += ')';
      i += 1;
    } else {
      out += ch;
      i += 1;
    }
  }
  out += ')'.repeat(state.stack[0].extraClose);
  return { source: out, groupNames: state.groupNames };
}

export function splitTopAlternatives(source) {
  const parts = [];
  let depth = 0;
  let inClass = false;
  let start = 0;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '\\') {
      i += 1;
    } else if (inClass) {
      if (ch === ']') inClass = false;
    } else if (ch === '[') {
      inClass = true;
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
    } else if (ch === '|' && depth === 0) {
      parts.push(source.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(source.slice(start));
  return parts;
}

export function buildRegExp(source, flags) {
  try {
    return new RegExp(source, flags);
  } catch (err) {
    throw new JqError(`Regex failure: ${err.message}`);
  }
}
