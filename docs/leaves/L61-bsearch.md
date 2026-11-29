# L61-bsearch

`bsearch/1` is a value builtin, registered in `src/builtins/bsearch.js`. It checks that the input is an array (jq's
`type_error(input, "cannot be searched from")`), then runs jq 1.8.2's midpoint binary search: compare the target with
the array's middle item using L11's jq order; on equality answer that midpoint, otherwise narrow to the lower or upper
half. With no match, the answer is `-1 - start`, where `start` is the insertion point. The comparison can raise jq's
`Comparison too deep` error for deeply nested values.

A runtime error in the argument is raised by `argCombos` before the search, as in jq.
