import { JqError } from '../../core/errors.js';
import { operatorOf } from '../../core/registry.js';
import { newObject } from '../../core/value.js';

const NON_CONSTANT = Symbol('nonconstant key');

// An identity emits no jq instructions, including inside a pipe.
function withoutIdentity(node) {
  if (node.kind !== 'Pipe') return node;
  const left = withoutIdentity(node.left);
  const right = withoutIdentity(node.right);
  if (left.kind === 'Identity') return right;
  if (right.kind === 'Identity') return left;
  return node;
}

function foldBinary({ op, left, right }) {
  const apply = operatorOf(op);
  if (apply === undefined) return NON_CONSTANT;
  const operands = [constantKey(left), constantKey(right)];
  if (operands.includes(NON_CONSTANT)) return NON_CONSTANT;
  try {
    return apply(...operands);
  } catch (error) {
    if (error instanceof JqError) return NON_CONSTANT;
    throw error;
  }
}

function foldArray(body) {
  const values = [];
  for (let term = body; term !== null;) {
    const node = withoutIdentity(term);
    const pair = node.kind === 'Comma';
    const value = constantKey(pair ? node.right : node);
    if (value === NON_CONSTANT) return NON_CONSTANT;
    values.push(value);
    term = pair ? node.left : null;
  }
  return values.reverse();
}

function foldObject(entries) {
  const object = newObject();
  for (const entry of entries) {
    const key = constantKey(entry.key);
    if (typeof key !== 'string') return NON_CONSTANT;
    const value = constantKey(entry.value);
    if (value === NON_CONSTANT) return NON_CONSTANT;
    object[key] = value;
  }
  return object;
}

function constantKey(expression) {
  const node = withoutIdentity(expression);
  switch (node.kind) {
    case 'Literal':
      return node.value;
    case 'Template':
      return node.parts.some((part) => typeof part !== 'string') ? NON_CONSTANT : node.parts.join('');
    case 'Binary':
      return foldBinary(node);
    case 'ArrayCons':
      return foldArray(node.body);
    case 'ObjectCons':
      return foldObject(node.entries);
    default:
      return NON_CONSTANT;
  }
}

export function hasInvalidConstantKey(node) {
  const value = constantKey(node);
  return value !== NON_CONSTANT && typeof value !== 'string';
}
