// L26-paths: path expressions, the builtins path(f), getpath(p), paths and paths(f), and path mode for `.`, `|`, `,`,
// access, slices, iteration, calls, `as` and def. Its row is in DESIGN.md "Leaves"; path mode is DESIGN.md "Path
// mode". The seed's stub: everything it registers and exports throws this leaf's not-implemented JqError; the
// leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineBuiltin, definePaths } from '../core/registry.js';

const LEAF = 'L26-paths';
const raise = () => notImplemented(LEAF);
// A gen-form stub: it raises on its first step, before any argument runs, so no case passes on it vacuously.
function* stub() {
  yield notImplemented(LEAF);
}

definePaths('Identity', raise);
definePaths('Pipe', raise);
definePaths('Comma', raise);
definePaths('Index', raise);
definePaths('Slice', raise);
definePaths('Iterate', raise);
definePaths('Call', raise);
definePaths('FuncDef', raise);
definePaths('Bind', raise);
defineBuiltin({ name: 'path', arity: 1, gen: stub });
defineBuiltin({ name: 'getpath', arity: 1, gen: stub, paths: stub });
defineBuiltin({ name: 'paths', arity: 0, gen: stub });
defineBuiltin({ name: 'paths', arity: 1, gen: stub });

// getPath(value, path): jq's getpath of one path array on one value.
export function getPath() {
  return notImplemented(LEAF);
}

// pathsOf(node, value, env): the path arrays `path(node)` yields on `value` in `env`, with jq's "Invalid path
// expression with result ..." error for a result that is no path.
export function pathsOf() {
  return notImplemented(LEAF);
}
