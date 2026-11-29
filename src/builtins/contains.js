import { JqError } from '../core/errors.js';
import { typeError2 } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { hasKey, isObject, typeOf } from '../core/value.js';

const MAX_CONTAINS_DEPTH = 10000;

function sameJvKind(a, b) {
  const ta = typeOf(a);
  if (ta !== typeOf(b)) return false;
  if (ta === 'boolean') return a === b;
  return true;
}

function scalarContains(a, b) {
  if (a === null) return true;
  if (typeof a === 'boolean') return a === b;
  if (typeof a === 'number') return a === b;
  return a.includes(b);
}

function makeFrame(a, b, depth) {
  if (depth > MAX_CONTAINS_DEPTH) throw new JqError('Containment check too deep');
  if (Array.isArray(a)) {
    return { kind: 'arr', a, b, depth, bi: 0, ai: 0 };
  }
  return { kind: 'obj', a, b, depth, keys: Object.keys(b), ki: 0 };
}

function advanceArray(frame, stack) {
  while (frame.bi < frame.b.length) {
    if (frame.ai >= frame.a.length) return false;
    const ai = frame.a[frame.ai];
    const bi = frame.b[frame.bi];
    frame.ai += 1;
    if (!sameJvKind(ai, bi)) continue;
    if (ai === null || typeof ai !== 'object') {
      if (scalarContains(ai, bi)) {
        frame.bi += 1;
        frame.ai = 0;
      }
      continue;
    }
    stack.push(makeFrame(ai, bi, frame.depth + 1));
    return null;
  }
  return true;
}

function advanceObject(frame, stack) {
  while (frame.ki < frame.keys.length) {
    const k = frame.keys[frame.ki];
    frame.ki += 1;
    if (!hasKey(frame.a, k)) return false;
    const av = frame.a[k];
    const bv = frame.b[k];
    if (!sameJvKind(av, bv)) return false;
    if (av === null || typeof av !== 'object') {
      if (!scalarContains(av, bv)) return false;
      continue;
    }
    stack.push(makeFrame(av, bv, frame.depth + 1));
    return null;
  }
  return true;
}

function deepContains(a, b) {
  if (a === null || typeof a !== 'object') return scalarContains(a, b);
  const stack = [makeFrame(a, b, 0)];
  let childResult = null;
  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    if (childResult !== null) {
      const res = childResult;
      childResult = null;
      if (top.kind === 'arr') {
        if (res) {
          top.bi += 1;
          top.ai = 0;
        }
      } else if (!res) {
        stack.pop();
        childResult = false;
        continue;
      }
    }
    const step = top.kind === 'arr' ? advanceArray(top, stack) : advanceObject(top, stack);
    if (step !== null) {
      stack.pop();
      childResult = step;
    }
  }
  return Boolean(childResult);
}

export function checkContains(a, b) {
  if (!sameJvKind(a, b)) {
    throw typeError2(a, b, 'cannot have their containment checked');
  }
  if (!Array.isArray(a) && !isObject(a)) return scalarContains(a, b);
  return deepContains(a, b);
}

defineBuiltin({ name: 'contains', arity: 1, fn: checkContains });
