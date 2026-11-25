// The wiring (leaf L01-api): every module of the program, imported once as the program loads, so each leaf's module
// fills its registry entries (src/core/registry.js) before jq() runs a filter. The shared core first, then each
// leaf's main module, layer by layer as design/dag.json orders them. No leaf adds a line here: a new file of a leaf
// is imported from that leaf's own main module. Wave 4's modules (src/conformance/) come last, in leaf order: each
// refines entries the modules before it registered (core/registry.js refine), a later leaf's over an earlier one's.

import './core/errors.js';
import './core/literal.js';
import './core/value.js';
import './core/dump.js';
import './core/messages.js';
import './core/syntax.js';
import './core/env.js';
import './core/registry.js';
import './core/eval.js';
import './core/patterns.js';

import './lexer/lexer.js';
import './parser/parser.js';

import './eval/basics.js';
import './eval/variables.js';
import './eval/access.js';
import './eval/iterate.js';
import './eval/collections.js';
import './eval/additive.js';
import './eval/multiplicative.js';
import './eval/compare.js';
import './eval/call.js';
import './eval/logic.js';
import './eval/conditional.js';
import './eval/try.js';
import './eval/define.js';
import './eval/reduce.js';
import './eval/alternative.js';
import './eval/foreach.js';
import './eval/label.js';
import './eval/patterns.js';
import './eval/pattern-alternatives.js';
import './eval/paths.js';
import './eval/paths-control.js';
import './eval/setpath.js';
import './eval/update.js';
import './eval/assign.js';
import './eval/update-ops.js';
import './eval/formats.js';

import './builtins/type-length.js';
import './builtins/keys-has.js';
import './builtins/map-select.js';
import './builtins/recurse.js';
import './builtins/add-any-all.js';
import './builtins/range.js';
import './builtins/limit-skip.js';
import './builtins/first-last.js';
import './builtins/loops.js';
import './builtins/entries.js';
import './builtins/with-entries.js';
import './builtins/sort.js';
import './builtins/group-by.js';
import './builtins/unique.js';
import './builtins/min-max.js';
import './builtins/contains.js';
import './builtins/inside.js';
import './builtins/indices.js';
import './builtins/index-rindex.js';
import './builtins/convert.js';
import './builtins/fromjson.js';
import './builtins/affixes.js';
import './builtins/trim.js';
import './builtins/explode-implode.js';
import './builtins/ascii-case.js';
import './builtins/split-join.js';
import './builtins/flatten-reverse.js';
import './builtins/walk.js';
import './builtins/formats-tabular.js';
import './builtins/base64.js';
import './builtins/transpose-combinations.js';
import './builtins/bsearch.js';
import './builtins/ieee.js';
import './builtins/finites.js';
import './builtins/math-rounding.js';
import './builtins/math-elementary.js';
import './builtins/math-binary.js';
import './builtins/math-decompose.js';
import './builtins/math-gamma.js';
import './builtins/math-bessel.js';
import './builtins/regex.js';
import './builtins/capture-scan.js';
import './builtins/split-regex.js';
import './builtins/sub-gsub.js';
import './builtins/time-parts.js';
import './builtins/strftime.js';
import './builtins/strptime.js';
import './builtins/streams.js';
import './builtins/sql.js';
import './builtins/introspection.js';
import './builtins/debug.js';

import './conformance/literal-text.js';
import './conformance/literal-negation.js';
import './conformance/literal-compare.js';
import './conformance/literal-parse.js';
import './conformance/literal-messages.js';
import './conformance/literal-formats.js';
