// What a jq run throws (DESIGN.md "Errors"). JqError is a runtime error: its `value` is exactly what jq's
// `try F catch .` sees, a message string for every error jq raises itself. JqCompileError is a program jq refuses
// to compile: its message is never compared, only its name. Break is the signal `break $name` sends to its `label`:
// not an Error, but a `try` between the break and its label stops it as jq-1.8.2's does (`catch` runs on the break's
// value), and so does a `?//` alternative before the last. notImplemented() is a stub's one statement.

/** A runtime error of the program; `value` is any jq value. */
export class JqError extends Error {
  constructor(value) {
    super(typeof value === 'string' ? value : 'jq error (not a string)');
    this.name = 'JqError';
    this.value = value;
  }
}

/** A program that does not compile: a syntax error, an unbound name, a wrong arity, a misplaced break. */
export class JqCompileError extends Error {
  constructor(message) {
    super(message);
    this.name = 'JqCompileError';
  }
}

/** `break $name` on its way to the label it names; `label` is the unique id the label bound (core/env.js). */
export class Break {
  constructor(label) {
    this.label = label;
  }
}

/** The value a stub's JqError carries, before the leaf id: never a message of jq's own. */
export const NOT_IMPLEMENTED = 'spec-jq: not implemented: ';

/** A stub's body: throws the not-implemented JqError of `leaf`, a leaf id of design/dag.json. */
export function notImplemented(leaf) {
  throw new JqError(`${NOT_IMPLEMENTED}${leaf}`);
}
