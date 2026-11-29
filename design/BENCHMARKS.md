# spec-jq: the benchmarks

Once a construct has landed, it can still get faster. The **perf lane** credits a pull request that makes spec-jq
measurably faster on one public benchmark **family**, without changing a single answer. This file says what each
family stresses, how a claim is checked and what it earns. `design/bench.json` is the machine copy of the families,
`tools/bench-gen.mjs` draws their instances, and `tools/bench.mjs` is the program each timed run executes.

Everything here is **checked**, and only checked: a claim stands on the readings of its checks, and a faster tree is
one that measured faster on the drawn instances, under the bars below.

- [The families](#the-families)
- [Instances are drawn per check](#instances-are-drawn-per-check)
- [How a claim works](#how-a-claim-works)
- [How a check measures](#how-a-check-measures)
- [Tiers and the threshold](#tiers-and-the-threshold)
- [What a claim earns](#what-a-claim-earns)
- [Refusals](#refusals)
- [Measuring on your own machine](#measuring-on-your-own-machine)

## The families

A family is one hot path of a jq implementation. Its programs use only the constructs of the leaves it **needs**, so
before those have landed a tree could not answer them. A family **opens** when the house names its **anchor**: a
frozen head of `main` on which every leaf it needs has landed, which its tiers count from (below). Each family has its
own anchor and opens on its own; until its anchor is named, it cannot be claimed and no check guards it. The first five
need wave-1 leaves only.

No family has an anchor yet. The round `desk-spec-jq-20261127`, which closes 2026-12-01 19:00 UTC, is scored on leaves
alone: the perf lane stays closed for it, and no perf credit counts toward its points or places. Anchors are named for
the next round.

| Family | Stresses | Needs (landed on its anchor) | Instances |
|---|---|---|---|
| **B01-compile** | Parse and compile. One program of about 8 KB a run: a few defs, then an object of dozens of keys whose values are nested arithmetic, comparisons, `if`/`elif`, interpolation, `reduce`, `try`, calls and small constructions, over a small input. The program is cheap to run, so the lexer, the parser, name resolution and any compile step dominate | wave 1 (L01 to L20) | 680 |
| **B02-cold-start** | Load time. Each instance runs in a fresh worker thread that imports `src/index.js` (every module, and whatever they do as they load: registration, tables, builtins defined in jq source) and then runs four small programs once each | wave 1 (L01 to L20) | 18 |
| **B03-iterate** | Iteration over a big array: 1,000 records a run, three programs over it with `.[]`, `select`, comparisons, `and`, `map`, field access, slices, iteration of nested arrays and of objects, `length`. The generator protocol, backtracking and value access dominate | L01 to L04, L06, L07, L08, L10, L11, L12, L13, L18, L20 | 205 |
| **B04-objects** | Objects: 500 records of 7 to 13 keys a run. Construction with literal, shorthand and computed keys, object addition and deep merge, `keys`, `keys_unsorted`, `has`, iteration of object values, a `reduce` that grows one object key by key | L01 to L12, L17, L18, L19, L20 | 65 |
| **B05-reduce** | Arithmetic and calls: 2,000 numbers a run. `reduce` with number, object and array accumulators, `+ - * / %`, `if` inside the update, defs with filter and `$` parameters called every step, small recursive defs (fib, powers of two) | L01 to L12, L14, L16, L17 | 135 |
| **B06-generators** | Generator plumbing: 1,500 numbers a run through `foreach` with extracts, `range` with steps, `limit` and `first` stopping a stream early, `last`, `label` and `break`, `//` over streams, `while`, `until`, `any` and `all` | L01 to L12, L14, L17, L18, L20, L21, L22, L23, L33 to L37 | 100 |
| **B07-paths** | Path mode and updates over a nested document of 200 items: `paths`, `paths(f)`, `path(f)`, `getpath`, `setpath` in a `reduce`, `del` over a `select`, `\|=`, `=` and `+=` over many paths, `..` | L01 to L12, L17 to L20, L26, L28 to L32 | 15 |
| **B08-strings** | Strings: 500 phrases a run, with wide code points, punctuation and padding. `split` and `join`, `ltrimstr`, `rtrimstr`, `startswith`, `endswith`, `trim`, `explode` and `implode`, ASCII case, `tostring` and `tojson`, interpolation, `@text`, `@json`, `@html`, `@uri`, `length` and `utf8bytelength` | L01 to L04, L07, L08, L09, L12, L18, L20, L48, L50, L51, L52, L53, L54, L57 | 20 |
| **B09-sort** | Ordering: 1,000 records a run. `sort_by` on one and two keys, `sort` of values of mixed types (jq's total order over nested arrays and objects), `group_by`, `unique`, `unique_by`, `min`, `max`, `min_by`, `max_by` | L01 to L04, L06 to L10, L12, L18, L20, G03 (L40 to L43) | 11 |
| **B10-regex** | Regular expressions: 400 lines a run, with wide code points before the matches. `test` (with and without the `i` flag), `match` with `g`, `capture` with named groups, `scan`, `split` and `splits`, `sub` and `gsub` with named captures in the replacement | L01 to L04, L06, L07, L08, L12, L18, L20, L70, L71, L72, L73 | 13 |

Every program gives exactly one output (an array or a summary) and raises no error on a correct tree. Each of the
first five families is sized so that one run of the wave-1 reference spends about 2 s of CPU on the check's clock net
of the null control (B06 to B10 keep a provisional count, scaled by jq-1.8.2's time on their programs, until a
tree runs them). The sizes are the house's to tune:
an instance count may change, and when the best tree of a family nears the clock's floor (below)
the house posts a bigger version of the family, the way it posts new case versions. Tiers already credited stay
credited.

## Instances are drawn per check

The families are public; their **instances are not fixed**. Each check picks a fresh seed, draws the instances with
`tools/bench-gen.mjs`, and reveals the seed after the check, so anyone can draw the same instances again. Each
family's programs are drawn from a small grammar over its constructs, as its field names, constants and input data
are, so the programs themselves differ from instance to instance and from seed to seed: the program texts of one draw
almost never recur in the next. Instance `i` depends only on the family, the seed and `i`, never on the clock or the
machine.

So recognising the programs of earlier draws does not carry over: a table of their texts, or a branch on one, matches
next to nothing the next check draws. Code that only these programs would take is still no implementation, and stays
in the record like any other (DESIGN.md "What a pull request must meet": every check is recorded).

## How a claim works

A perf pull request changes code under `src/` and adds or changes **exactly one** claim file,
`docs/perf/<family id>.md`, for example `docs/perf/B03-iterate.md`. The file's name is the claim; its text, what you
changed and why it is faster, is for readers and is never scored. A pull request with no `docs/perf/*.md` file is an
ordinary leaf pull request, and no benchmark runs for it.

A perf pull request is accepted when all of these hold:

1. **Every leaf-lane bar that applies.** Every hidden case that passes on the head still passes (a perf pull request
   that loses one is refused), and the quality gate is clean (DESIGN.md "What a pull request must meet", 6 and 7).
2. **It completes no leaf.** A pull request that newly completes a leaf is a leaf pull request: send the leaf and the
   speed-up separately.
3. **The family is open.** The house has named its anchor, and every leaf the family needs has landed.
4. **The same answers.** On every benchmark instance of every family the check runs, the tree's records (each output,
   and any error) are byte for byte the head's.
5. **Faster than the head.** At least **1.10x** the head's speed on the claimed family, as a one-sided 95% lower
   bound, not a point estimate.
6. **A new tier.** That speed crosses a tier the head has not reached (below).
7. **No family traded away.** On every family the check guards (below), the tree is not more than 3% slower than
   the head: each round's candidate run against the head's of the same round, over every heat that guards it.

## How a check measures

- **The clock is outside the run.** A timed run is one execution of `node tools/bench.mjs` on one tree, and its CPU
  time is read by the machine that runs it, as the CPU time of the whole process and every thread it starts. Nothing
  the tree or the runner prints or writes is a time. Its wall is read beside it: a candidate whose wall over its CPU
  on the claimed family passes 1.15 times the head's slept off the clock, and that is no speed-up.
- **Four arms on the claimed family, interleaved.** A heat is a warm-up round and then 17 counted rounds (an early
  stop may run the claimed family on to 30). Each round runs the family's **anchor** (its frozen build, below), the
  **head**, your **candidate** (the head with your files) and a **null** control (`--mode null`: the same instances
  drawn, nothing of any tree run), one at a time on one CPU, in an order drawn from the seed, round by round.
- **Guards, a seeded few a heat.** Each heat also guards up to 9 of the other open families (all of them while ten or
  fewer are open), drawn from its seed (families an earlier heat of the check did not guard go first), in the head,
  candidate and null arms over its first 17 rounds. A guard runs no anchor arm: it only asks that the candidate is not
  slower than the head, judged once both heats are in, one test a family at a family-wise 10% over all of them.
- **The control comes off first.** The null arm's median is subtracted from every run, so node's start and the
  drawing of instances cancel out. What is left is the tree's own time: loading `src/index.js` and the jq calls.
- **Robust statistics.** Ratios use trimmed means (Yuen, 2 trimmed from each end) and one-sided 95% intervals.
- **Two heats.** A claim that passes one heat is checked again, with a fresh seed and where possible on another
  machine, before it is credited. Both must pass.
- **A floor.** A heat in which the anchor's net time on the claimed family reads under 20 ticks of the clock (200 ms
  at a 10 ms tick) decides nothing: that is the house's fault to fix with a bigger family, never your refusal.

## Tiers and the threshold

Tiers count from the family's **anchor**, the frozen head named when that family opened; each family has its own, and
it never moves once a claim on that family is credited. For a tree whose net time on a family is `x`, its tier is

```
k(x) = floor( ln(the family's anchor time / x) / ln 1.25 )
```

so tier 1 is 1.25x the anchor's speed, tier 2 is 1.5625x, tier 3 about 1.95x, each a step of 1.25x. A claim reaches a
new tier when the tier of the **lower bound** of its speed over the anchor is above the tier of the head's **point
estimate**, the head's never counted below tier 0 (so a family's first claim needs tier 1). Because the head is
measured in every heat, the best landed speed needs no stored record: it is the head.

Both bars hold at once: at least 1.10x over the head, and a new 1.25x tier. A 1.12x gain on a head halfway through a
tier is refused; bundle it with more until it crosses one.

## What a claim earns

The credit is `perf:<family>:t<k>`, where `k` is the candidate's tier, and the first valid pull request for it by
receipt takes it; a later one at the same tier is its duplicate. Its weight follows the tiers it crosses past the
head's:

| tiers crossed | weight |
|---|---|
| 1 | 2 |
| 2 | 3 |
| 3 or 4 | 5 |
| 5 or more | 8 |

## Refusals

| reason | when |
|---|---|
| `wrong_output` | a benchmark record differs from the head's for the same instance, a timed run did not finish, or a hidden case the head passes now fails |
| `not_isolated` | it newly completes a leaf |
| `out_of_scope` | the claimed family is not open: the house has named no anchor for it (refused before anything is timed), or a leaf it needs has not landed |
| `not_reproduced` | under 1.10x the head at the lower bound ("below the improvement threshold"), or no new tier ("crosses no new tier") |
| `test_failed` | a guarded family got more than 3% slower than the head, its rounds paired and pooled over the heats |
| `policy_violation` | the quality gate failed (refused before anything is timed), or the candidate's wall over its CPU passed 1.15 times the head's |

## Measuring on your own machine

The checker's own tools run anywhere node 22 does. From the repository root:

```
node tools/bench-gen.mjs --family B03-iterate --seed 1a2b3c --instances 2     # the instances, one JSON line each
node tools/bench.mjs --family B03-iterate --seed 1a2b3c --tree . --out /tmp/bench.json --records /tmp/records.txt
node tools/bench.mjs --family B03-iterate --seed 1a2b3c --mode null --out /tmp/null.json
```

`bench.mjs` writes `{schema, family, seed, mode, instances, outputs_sha256}`: run it on your tree and on `main`, and
the two digests must be equal (`--records` writes every record, one a line, for a `diff`). Time each with your shell's
`time` and take user plus system CPU, minus the null run's; interleave the two trees over several rounds before you
believe a ratio. Your machine is not the check's, so a ratio is a guide, never a promise.
