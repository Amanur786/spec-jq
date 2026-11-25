// Destructuring's one entry point (DESIGN.md "Patterns"), so `as`, reduce and foreach bind alike. A pattern is
// {kind: 'VarPattern', name} (bound here), or a kind a leaf registers a matcher for (ArrayPattern, ObjectPattern).
// A binder holds a list of patterns: one, or the `?//` alternatives, which the 'Alternatives' entry binds.
// Wave 4's guard (core/eval.js): once literals are on, a `$name` binds the value as it is, and every other pattern
// and the alternatives binder see it plain (core/literal.js), so no literal reaches a matcher of waves 1 to 3.

import { carrying, plain } from './literal.js';
import { patternOf } from './registry.js';

/** Each Env that binding `pattern` to `value` gives, in jq's order (a `$name` gives exactly one). */
export function destructure(pattern, value, env) {
  if (pattern.kind === 'VarPattern') return [env.withVar(pattern.name, value)];
  const match = patternOf(pattern.kind);
  if (match === undefined) throw new Error(`spec-jq: no matcher for ${pattern.kind}`);
  return match(pattern, carrying() ? plain(value) : value, env);
}

/** The outputs of `body(env)` for each binding of `patterns` (one pattern, or `?//` alternatives) to `value`. */
export function* bindPatterns(patterns, value, env, body) {
  if (patterns.length > 1) {
    const alternatives = patternOf('Alternatives');
    if (alternatives === undefined) throw new Error('spec-jq: no binder for ?// alternatives');
    yield* alternatives(patterns, carrying() ? plain(value) : value, env, body);
    return;
  }
  for (const bound of destructure(patterns[0], value, env)) yield* body(bound);
}
