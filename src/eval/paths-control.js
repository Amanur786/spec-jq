// L27-paths-control: path mode through control flow, for if, `//`, try and `?`, reduce, foreach, label and break.
// Its row is in DESIGN.md "Leaves"; path mode is DESIGN.md "Path mode". The seed's stub: everything it registers
// throws this leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { definePaths } from '../core/registry.js';

const LEAF = 'L27-paths-control';
const stub = () => notImplemented(LEAF);

definePaths('If', stub);
definePaths('Alternative', stub);
definePaths('Try', stub);
definePaths('Reduce', stub);
definePaths('Foreach', stub);
definePaths('Label', stub);
