// The tables that make the design table-driven (DESIGN.md "The registry"). Each leaf's module fills its own entries
// as it loads (src/modules.js loads every one), and the parser core, the evaluator and the call leaf read them, so a
// leaf's pull request replaces its own files and touches no other leaf's. A key is defined once: a second definition
// is a wiring bug and throws as the module loads.
//
//   syntax     table 'prefix' | 'infix' | 'postfix' | 'statement' | 'pattern', key (core/syntax.js tokenKey, or a
//              postfix key: 'field', '[', '[]', 'dotstring', '?') -> parse(p, token[, left]) -> node
//   node       AST kind -> evaluate(node, input, env) -> iterable of values
//   paths      AST kind -> paths(node, pv, env) -> iterable of {path, value} (path mode; core/eval.js)
//   pattern    pattern kind -> match(pattern, value, env) -> iterable of Envs; 'Alternatives' -> bind(patterns,
//              value, env, body) -> iterable of values (core/patterns.js)
//   operator   Binary op -> (left, right) -> value
//   builtin    'name/arity' -> {name, arity, fn | gen | params+body, paths?} (DESIGN.md "Builtins")
//   format     name of `@name` -> (value) -> string

const SYNTAX_TABLES = ['prefix', 'infix', 'postfix', 'statement', 'pattern'];
const TABLES = [...SYNTAX_TABLES, 'node', 'paths', 'match', 'operator', 'builtin', 'format'];
const tables = new Map(TABLES.map((t) => [t, new Map()]));

function define(table, key, entry) {
  const map = tables.get(table);
  if (map === undefined) throw new Error(`spec-jq: no registry table ${table}`);
  if (map.has(key)) throw new Error(`spec-jq: ${table} ${key} is defined twice`);
  map.set(key, entry);
}

function read(table, key) {
  return tables.get(table).get(key);
}

/** Registers a parse function: `table` one of prefix, infix, postfix, statement, pattern. */
export function defineSyntax(table, key, parse) {
  if (!SYNTAX_TABLES.includes(table)) throw new Error(`spec-jq: no syntax table ${table}`);
  define(table, key, parse);
}

/** The parse function under `key` in `table`, or undefined. */
export function syntaxOf(table, key) {
  return read(table, key);
}

/** Registers the evaluator of AST nodes of `kind`. */
export function defineNode(kind, evaluate) {
  define('node', kind, evaluate);
}

/** The evaluator of `kind`, or undefined. */
export function nodeOf(kind) {
  return read('node', kind);
}

/** Registers the path-mode evaluator of AST nodes of `kind`. */
export function definePaths(kind, paths) {
  define('paths', kind, paths);
}

/** The path-mode evaluator of `kind`, or undefined (core/eval.js then applies the identity rule). */
export function pathsOf(kind) {
  return read('paths', kind);
}

/** Registers the matcher of patterns of `kind` (or the binder of `?//` alternatives, kind 'Alternatives'). */
export function definePattern(kind, match) {
  define('match', kind, match);
}

/** The matcher of `kind`, or undefined. */
export function patternOf(kind) {
  return read('match', kind);
}

/** Registers a binary operator's value function. */
export function defineOperator(op, fn) {
  define('operator', op, fn);
}

/** The value function of `op`, or undefined. */
export function operatorOf(op) {
  return read('operator', op);
}

/** Registers a builtin: {name, arity, ...} with exactly one of fn, gen, body (DESIGN.md "Builtins"). */
export function defineBuiltin(definition) {
  const kinds = ['fn', 'gen', 'body'].filter((k) => definition[k] !== undefined);
  const key = `${definition.name}/${definition.arity}`;
  if (kinds.length !== 1) throw new Error(`spec-jq: builtin ${key} needs exactly one of fn, gen, body`);
  define('builtin', key, definition);
}

/** The builtin `name/arity`, or undefined. */
export function builtinOf(name, arity) {
  return read('builtin', `${name}/${arity}`);
}

/** Every registered builtin as 'name/arity', in registration order. */
export function builtinKeys() {
  return [...tables.get('builtin').keys()];
}

/** Registers the function of format `@name`. */
export function defineFormat(name, fn) {
  define('format', name, fn);
}

/** The function of format `@name`, or undefined. */
export function formatOf(name) {
  return read('format', name);
}
