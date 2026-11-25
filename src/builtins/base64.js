// L59-base64: the formats @base64, @base64d, @base32 and @base32d, over UTF-8 bytes, with jq's handling of invalid
// input. Its row is in DESIGN.md "Leaves". The seed's stub: everything it registers throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole.

import { notImplemented } from '../core/errors.js';
import { defineFormat } from '../core/registry.js';

const LEAF = 'L59-base64';
const stub = () => notImplemented(LEAF);

defineFormat('base64', stub);
defineFormat('base64d', stub);
defineFormat('base32', stub);
defineFormat('base32d', stub);
