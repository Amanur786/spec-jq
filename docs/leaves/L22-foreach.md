# L22-foreach

`foreach SOURCE as $x (INIT; UPDATE)` and `foreach SOURCE as $x (INIT; UPDATE; EXTRACT)`.

## Nodes

- `Foreach {source, patterns, init, update, extract}` — `extract` is a node or `null` for the two-part form.

## Semantics (jq 1.8.2)

- Each output of INIT is a starting state. For each state, SOURCE runs on the program's input — re-run for each INIT output, unlike `reduce`, whose later INIT outputs run SOURCE on null (`foreach .[] as $x ((0, 10); . + $x)` on `[1, 2]` gives 1, 3, 11, 13).
- For each SOURCE item, `$x` binds and UPDATE runs with `.` the current state. Every output of UPDATE becomes the new state, in order: `foreach (1, 2) as $x (0; ., . + 1)` gives 0, 1, 1, 2. An UPDATE with no output emits nothing and leaves the state `null` for the next item.
- Two-part form: each new state is yielded. Three-part form: EXTRACT runs on each new state with `$x` still bound, and its outputs are yielded (`foreach .[] as $x (0; . + $x; [$x, .])` on `[1, 2, 3]` gives `[1, 1], [2, 3], [3, 6]`). EXTRACT never runs on the initial state, and a SOURCE with no items yields nothing.
- `$x` is not in scope in INIT (`foreach .[] as $x ($x; .)` does not compile); it is in scope in UPDATE and EXTRACT.
- Errors in SOURCE, INIT, UPDATE or EXTRACT propagate after the outputs before them.

## Exports

None shared. No path-mode evaluator is registered here; L27-paths-control owns `Foreach`'s.
