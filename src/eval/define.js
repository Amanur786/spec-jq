// L16-def: `def name: body;` and `def name(f; $x): body;` with closures, recursion, shadowing and arity overloading.

import { Env } from '../core/env.js';
import { JqCompileError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { paramScope } from './call.js';

const defMeta = new WeakMap();

class DeferScope {
  constructor(inner, unresolved) {
    this.inner = inner;
    this.unresolved = unresolved;
  }

  withVar(name, value) {
    return new DeferScope(this.inner.withVar(name, value), this.unresolved);
  }

  withFunc(name, arity, definition) {
    return new DeferScope(this.inner.withFunc(name, arity, definition), this.unresolved);
  }

  withLabel(name, id) {
    return new DeferScope(this.inner.withLabel(name, id), this.unresolved);
  }

  hasVar(name) {
    if (this.inner.hasVar(name)) return true;
    this.unresolved.push(`$${name} is not defined`);
    return true;
  }

  getVar(name) {
    if (name === '*unresolved') return this.unresolved;
    return this.inner.getVar(name);
  }

  getFunc(name, arity) {
    return this.inner.getFunc(name, arity);
  }

  getLabel(name) {
    return this.inner.getLabel(name);
  }
}

function unwrapScope(scope) {
  let cur = scope;
  while (cur instanceof DeferScope) cur = cur.inner;
  return cur;
}

function parseParams(p) {
  const params = [];
  if (!p.accept('(')) return params;
  do {
    const tok = p.next();
    if (tok.type === 'ident') {
      params.push(tok.value);
    } else if (tok.type === 'binding') {
      params.push(`$${tok.value}`);
    } else {
      p.fail(`expected parameter name, not ${tok.type}`);
    }
  } while (p.accept(';'));
  p.expect(')');
  return params;
}

function walkCall(node, env, visited) {
  for (const arg of node.args) walkReachable(arg, env, visited);
  const target = env.getFunc(node.name, node.args.length);
  if (target === undefined || typeof target !== 'object' || target === null || visited.has(target)) return;
  visited.add(target);
  const meta = defMeta.get(target);
  if (meta.unresolved.length > 0) throw new JqCompileError(meta.unresolved[0]);
  let bodyEnv = meta.reachEnv;
  for (const param of target.params) {
    const pname = param.startsWith('$') ? param.slice(1) : param;
    bodyEnv = bodyEnv.withFunc(pname, 0, true);
  }
  walkReachable(target.body, bodyEnv, visited);
}

function walkReachable(node, env, visited) {
  if (node === null || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walkReachable(item, env, visited);
    return;
  }
  if (node.kind === 'FuncDef') {
    const nextEnv = env.withFunc(node.name, node.params.length, node);
    defMeta.get(node).reachEnv = nextEnv;
    walkReachable(node.rest, nextEnv, visited);
    return;
  }
  if (node.kind === 'Call') {
    walkCall(node, env, visited);
    return;
  }
  for (const key of Object.keys(node)) {
    if (key === 'kind') continue;
    walkReachable(node[key], env, visited);
  }
}

function parseDef(p) {
  const name = p.expect('ident').value;
  const params = parseParams(p);
  p.expect(':');
  const unresolved = [];
  const baseWithSelf = unwrapScope(p.scope).withFunc(name, params.length, true);
  const bodyScope = new DeferScope(paramScope(baseWithSelf, params), unresolved);
  const body = p.withScope(bodyScope, () => p.parseQuery());
  p.expect(';');
  const restScope = p.scope.withFunc(name, params.length, true);
  const rest = p.withScope(restScope, () => p.parseQuery());
  const node = { kind: 'FuncDef', name, params, body, rest };
  defMeta.set(node, { unresolved, reachEnv: null });
  if (!(p.scope instanceof DeferScope)) {
    walkReachable(node, Env.empty(), new Set());
  }
  return node;
}

function evaluateFuncDef(node, input, env) {
  const definition = { params: node.params, body: node.body, env: null };
  const nextEnv = env.withFunc(node.name, node.params.length, definition);
  definition.env = nextEnv;
  return evaluate(node.rest, input, nextEnv);
}

defineSyntax('statement', 'def', parseDef);
defineNode('FuncDef', evaluateFuncDef);
