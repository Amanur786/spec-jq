// L58-formats-tabular: the formats @csv, @tsv and @sh. Its row is in DESIGN.md "Leaves". The seed's stub: everything
// it registers throws this leaf's not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineFormat } from '../core/registry.js';

const LEAF = 'L58-formats-tabular';
const stub = () => notImplemented(LEAF);

defineFormat('csv', stub);
defineFormat('tsv', stub);
defineFormat('sh', stub);
