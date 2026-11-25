// An environment: what each name means at one point of a program (DESIGN.md "Environments"). Persistent: every
// with*() returns a new Env over its parent and changes nothing, so a closure keeps the Env it was made in. Three
// namespaces: variables (`$name` -> a jq value), functions (`name/arity` -> a definition) and labels (`$name` of a
// label -> its unique id). The parser keeps one to resolve names at compile time (the values there are only
// markers); the evaluator keeps one for each point of a run.

const NONE = Symbol('none');

export class Env {
  constructor(parent = null, space = null, key = null, value = undefined) {
    this.parent = parent;
    this.space = space;
    this.key = key;
    this.value = value;
  }

  /** The empty environment: nothing bound. */
  static empty() {
    return new Env();
  }

  /** This environment with `$name` bound to `value`. */
  withVar(name, value) {
    return new Env(this, 'var', name, value);
  }

  /** This environment with function `name` of `arity` parameters bound to `definition`. */
  withFunc(name, arity, definition) {
    return new Env(this, 'func', `${name}/${arity}`, definition);
  }

  /** This environment with label `name` bound to `id`. */
  withLabel(name, id) {
    return new Env(this, 'label', name, id);
  }

  lookup(space, key) {
    for (let env = this; env !== null; env = env.parent) {
      if (env.space === space && env.key === key) return env.value;
    }
    return NONE;
  }

  /** Whether `$name` is bound. */
  hasVar(name) {
    return this.lookup('var', name) !== NONE;
  }

  /** The value of `$name`; undefined when unbound. */
  getVar(name) {
    const value = this.lookup('var', name);
    return value === NONE ? undefined : value;
  }

  /** The innermost definition of `name/arity`; undefined when there is none. */
  getFunc(name, arity) {
    const value = this.lookup('func', `${name}/${arity}`);
    return value === NONE ? undefined : value;
  }

  /** The id of label `name`; undefined when no such label encloses this point. */
  getLabel(name) {
    const value = this.lookup('label', name);
    return value === NONE ? undefined : value;
  }
}
