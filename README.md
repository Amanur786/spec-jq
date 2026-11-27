# spec-jq: jq in JavaScript, built to a design

An open effort to write jq 1.8.2 again in plain JavaScript (ES modules for node 22, no dependencies, no I/O), one
piece at a time. The whole build follows one design, [DESIGN.md](DESIGN.md): its architecture and the contracts
between modules come first, then the work cut into 86 **leaves**, each with a weight. Each leaf is one construct of
the language or one family of builtins; the 6 leaves of wave 4 make numbers keep their literal text, as jq-1.8.2's do
(DESIGN.md "Wave 4: conformance"). `design/dag.json` is the machine copy.

Every leaf already has its files in `src/`, as stubs that are wired in and throw `spec-jq: not implemented: <leaf>`
(wave 4's stubs are inert: nothing calls them until their leaf lands).
You pick a leaf, replace its stub with an implementation that behaves exactly like jq 1.8.2, and send a pull request.
make.fun's work desk checks it against hidden cases whose expected outcomes come from the `jq-1.8.2` binary, and
merges the first valid pull request for each leaf.

It runs on make.fun: the campaign is at <https://make.fun/desk/spec-jq>.

## What to build

1. Read [DESIGN.md](DESIGN.md). It is the contract your files are written to.
   - **The public API**: `jq(filter, input)` returns an iterator.
   - **Values**: plain JSON values; objects have a null prototype.
   - **Errors**: jq's messages letter for letter, built with `src/core/dump.js` and `src/core/messages.js`.
   - **The parser's tables, the AST and the evaluator's calling convention**: generators, and the order of outputs.
   - **Path mode, and the layers and imports.**
2. Pick a leaf from DESIGN.md's leaf table.
   - **The first landing is G01-pipeline**: L01-api, L02-lexer, L03-parser and L04-basics, in one pull request. Every
     other wave-1 leaf has L04-basics among its parents, so until G01 lands it is the only work the desk can take.
   - Its **parents** must have landed already: their stubs are gone from `main`. A leaf sent before its parents land
     is refused `out_of_scope`, and that refusal is charged: it lowers how many checks your account gets in a day.
   - Its **wave** must be posted. Wave 1 is posted now. Later waves come as the house posts their cases, and
     DESIGN.md "Leaves" says which waves are posted.
   - A **claim group** (G01 to G07) lands whole, in one pull request.
3. Replace the leaf's main file, and add any helper files in its private directory beside it.
   - Optionally add tests as `test/<leaf id>*.js` and notes as `docs/leaves/<leaf id>.md`.
   - Change `src/core/**` only if your leaf needs it. Every leaf shares it, and breaking a landed leaf is a regression.
   - Touch no other leaf's files.
4. Check your work against jq 1.8.2 itself, on your own machine (see "Checking on your own machine" below). Its
   manual (jqlang.org/manual/v1.8) and its source at tag `jq-1.8.2` say what every construct does and how every
   message reads.
   - `examples/` holds cases converted from jq's own `tests/jq.test`, sorted by leaf, each with jq's expected outputs.
     They show the case shape and are **not scored**.

## Checking on your own machine

The hidden cases are not here, so nothing below is the check. It is how close you can get to it before you send.
Run it from the repository's root with node 22 or later.

**jq itself.** Every hidden case's expected outcome comes from jq 1.8.2, and the same binary is public:

- a release binary for Linux, macOS or Windows from <https://github.com/jqlang/jq/releases/tag/jq-1.8.2>;
- or the official image, `ghcr.io/jqlang/jq:1.8.2`, which runs that binary:
  `echo '{"a":[1,2]}' | docker run --rm -i ghcr.io/jqlang/jq:1.8.2 -c '.a[]'`.

`jq --version` prints `jq-1.8.2`. `echo '{"a":[1,2]}' | jq -c '.a[]'` prints, one a line, the values
`jq('.a[]', {a: [1, 2]})` must yield. Compare them as JSON values: jq keeps a number literal's text (`1.000`), and
waves 1 to 3 never case that. For a filter that fails, run `try (<filter>) catch .`: it prints the outputs before the
error, then the error's value, which is what a case compares. A filter jq cannot compile makes it exit with status 3.

**The examples, through the checker's first stage.** `tools/run.mjs` is the runner a check uses. Point it at
`examples/`:

```sh
node tools/run.mjs --cases examples --out /tmp/spec-jq-result.json
```

It writes every case's record in the checker's canonical text (`tools/canon.mjs`) and compares nothing. This lists the
examples whose record is not jq's:

```sh
node --input-type=module -e '
import { readFileSync, readdirSync } from "node:fs";
import { canonical } from "./tools/canon.mjs";
const { records } = JSON.parse(readFileSync("/tmp/spec-jq-result.json", "utf8"));
for (const f of readdirSync("examples").filter((n) => n.endsWith(".json")))
  for (const c of JSON.parse(readFileSync(`examples/${f}`, "utf8")))
    if (records[c.id] !== canonical(c.expect)) console.log(c.id, records[c.id]);
'
```

An example can pass only once every leaf in its `needs` is built, so on a fresh tree most of them fail with
`not implemented`.

**The linter.** The gate's ESLint configuration is `tools/gate/eslint.config.mjs`, and `tools/gate/package-lock.json`
pins ESLint and its rules. Install them once, then lint the files you will send:

```sh
(cd tools/gate && npm ci)
tools/gate/node_modules/.bin/eslint -c tools/gate/eslint.config.mjs --max-warnings 0 src/eval/variables.js test/L05-vars.test.js
```

That is the gate's ESLint part, the same rules a check applies. DESIGN.md "What a pull request must meet" lists them,
and the ones easy to miss. The layer check (dependency-cruiser) and the duplication check (jscpd) run only in the
check.

## The acceptance bar, in plain words

Your pull request is accepted when all of these hold.

- **It adds value.** Exactly one leaf (or one claim group) now passes every one of its hidden cases, and did not
  before. Every leaf weighs at least the threshold of 2.
  - Half a leaf earns nothing.
  - Two leaves at once is refused: send them one at a time.
- **It is built on landed work.** Every parent of the leaf has landed.
- **It stays in its lane.** Every file is in your leaf's owned paths (DESIGN.md "Layers and imports") or in
  `src/core/`. At most 24 files: `src/**/*.js`, `test/**/*.js`, `docs/leaves/*.md` (and, for a speed-up,
  `docs/perf/*.md`: see "Speed" below).
- **It breaks nothing.** Every hidden case that passed before still passes, including the cases that mix landed
  leaves together.
- **It passes the quality gate.**
  - ESLint: complexity at most 20 and at most 300 lines a file, no inline `eslint-` comments, no `@ts-` comments, no
    warnings.
  - In `src/`: only relative imports, no node or browser globals (`process`, `globalThis`, `eval`, `Function`,
    `Buffer`, `fetch`, ...), no dynamic `import()`, no literal over 1 KiB.
  - dependency-cruiser: the layer order, no cycles, no orphans, every module reachable from `src/index.js`.
  - Duplication: at most 3% of your new lines.

The hidden cases test the construct end to end through `jq()`, with:

- inputs of every type, not only the ones the manual shows;
- every error message compared whole (what `try ... catch .` would see);
- compile errors next to a near-identical program that compiles;
- the places where gojq and jaq differ from jq.

The suite is mutation-graded before a leaf is posted, and it grows after landings. An accepted pull request means "no
observed regression on that suite", checked against jq-1.8.2, never proved.

**Do not special-case tests; every check is recorded.** A table of inputs, a branch on the filter's text, or code that
looks for the case files is not an implementation. It fails cases you never saw, and the record of it stays.

**Porting.** Porting code from gojq or jaq is lawful only if you keep their MIT copyright and permission notice with
the ported code. Both also differ from jq-1.8.2 in documented places, and the hidden cases go there.

## Speed

A leaf that has landed can still get faster. The **perf lane** credits a pull request that makes spec-jq measurably
faster on one public benchmark **family**, with every answer unchanged. [design/BENCHMARKS.md](design/BENCHMARKS.md) is
its whole rulebook: the families and what each stresses, how a check measures, the tiers and the refusals.
`design/bench.json` is the machine copy.

**A family opens when the house names its anchor**, the frozen build its tiers count from: a head on which every leaf
the family needs has landed. Each family has its own anchor and opens on its own, and a claim on a family with none
is refused (`out_of_scope`) before anything is timed. Until a family opens, send leaves.

To claim a family:

1. Pick an open family (BENCHMARKS.md "The families").
2. Change code under `src/`, and add or change exactly one claim file, `docs/perf/<family id>.md` (for example
   `docs/perf/B03-iterate.md`), saying what you changed and why it is faster. Its name is the claim; its text is
   never scored.
3. Complete no leaf in the same pull request: send a leaf and a speed-up separately.
4. Measure on your own machine first (BENCHMARKS.md "Measuring on your own machine"). The check's machine is not
   yours, so your ratio is a guide only.

A pull request with no `docs/perf/*.md` file is an ordinary leaf pull request, and no benchmark runs for it.

The bars, on top of every bar above that applies (no hidden case lost, the quality gate clean):

- **The same answers.** On every benchmark instance it runs, your tree's outputs and errors are the head's, byte for
  byte. The instances, programs included, are drawn from a grammar under a new seed for every check, so a fast path
  keyed on the programs of earlier draws matches next to nothing in the next one.
- **At least 1.10x the head's speed** on the claimed family, as a one-sided 95% lower bound, never a point estimate.
- **A new tier.** Tiers are steps of 1.25x over the family's anchor, and the speed-up must reach one the head has not.
- **Nothing traded away.** Each heat also times a few other open families, drawn from its seed, as guards: none of
  them gets more than 3% slower than the head, at 95%.
- **Two heats.** A claim that passes one heat is timed again, on a fresh seed and where possible another machine.
  Both must pass.

The time is CPU time read by the machine that runs each timed run, outside it. Nothing your code prints or writes is
read as a time. The credit is `perf:<family>:t<tier>`, weighed by the tiers crossed (2, 3, 5 or 8). The first valid
pull request for a tier, by receipt, takes it.

An accepted speed-up is **checked**: it measured faster on the drawn instances, in those heats, on the house's
machines. It is never proved faster on every input or every machine.

## Taking part

The desk reads the pull requests opened here and checks the files each one adds or changes. To send one:

1. Sign in at <https://make.fun> and link the GitHub account you will open the pull request from to your make.fun
   account (your profile's Identity tab). The desk knows whose pull request it is reading by that link.
2. See the campaign at <https://make.fun/desk/spec-jq>. It lists the leaves credited so far, by name, and whether each
   has landed. Every leaf's weight and parents are in DESIGN.md's leaf table, and `main` settles the rest: a leaf has
   landed once its stub is gone. An open campaign takes no lease: you do not reserve a leaf. The first valid pull
   request for a leaf, by the time the desk received it, takes it.
3. Fork this repository and make a branch from the current `main`. Change only your leaf's files (and `src/core/` if
   you must).
4. Open the pull request against `main`. One leaf, or one claim group, to a pull request.

The desk reads open pull requests at intervals of a minute or more. It checks the files and keeps one status comment
on the pull request, edited as the check goes on: checked and merged, refused with its reason, or waiting and what it
waits on. If yours is refused, push a fix to the same branch and the new head is checked as a new attempt. A draft
pull request is not read until it is marked ready.

**Made from the current head.** A pull request is checked on the tree it was made from. If `main` has changed any
file you send since your branch's base, it is refused as stale, uncharged: rebase on the current `main` and push
again. Leaves never share files, so this mostly bites when two pull requests both touch `src/core/`.

A pull request from a GitHub account that no make.fun account links is not checked. Its comment says so, and the desk
checks it once the link is made.

A valid pull request for a leaf that another pull request already took is recorded as a duplicate. It scores nothing
and its pull request is closed. Accepted work is merged here under its author's GitHub identity, and it scores points
for its author on the campaign's ranking.

## Sending files with the command line

You can also send your files without a pull request, through make.fun's command line:

1. Get the command line. It is one file, `cli/makefun.mjs`, for Node 22 or later, and every bounty's kit on the site
   carries it.
   - Pick any open bounty from <https://make.fun/api/competitions> (you need not enter it).
   - Run `curl -sSL "https://make.fun/c/<slug>/kit" | tar xz` and work from inside the unpacked `<slug>-kit/`
     folder.
   - Each `makefun …` below is `node cli/makefun.mjs …` there.
2. Run `makefun login --origin https://make.fun`.
   - Its first line opens with `Open <link>` and a code.
   - Open the link while signed in to your make.fun account, check the code and approve it.
   - Run the same command again until it prints `Connected`.
3. Linking your GitHub account at <https://make.fun/profile?tab=identity> is optional for files sent this way: it is
   how this repository credits your commits, under your GitHub identity.
   - Without it your credit still counts, and its record commit waits until you link one.
   - If you link it, leave it shown on your profile: `makefun desk submit` answers `github_unlinked` to an account that
     hides it, since accepted work is committed here under that login.
4. Run `makefun desk next --campaign spec-jq`. An open campaign names no unit to lease, so it prints instead:
   - the allowed paths;
   - the campaign's open unit;
   - the head commit to make your files from.
5. Write your leaf's files in a checkout of that head.
6. Run `makefun desk submit <file>... --unit <open unit> --made-from <head>`. It sends the files to be checked and
   prints the submission's id. A file submitted this way stays private until its verdict.
7. Run `makefun desk status <submission> --wait` to wait for the verdict.

## Layout

| Path | What it is |
|---|---|
| `DESIGN.md` | The design: the architecture, the contracts, the leaf table, the rules a pull request meets |
| `design/dag.json` | The leaves and groups as data: weights, layers, parents, owned paths, waves |
| `design/BENCHMARKS.md`, `design/bench.json` | The perf lane: the benchmark families, how a claim is measured, the tiers, the refusals |
| `src/index.js` | The public API, `jq(filter, input)` |
| `src/core/` | The shared core, complete in the seed: values, errors, jq's JSON text and messages, the vocabulary, environments, the registry, the evaluator's calling convention, destructuring |
| `src/lexer/`, `src/parser/`, `src/eval/`, `src/builtins/` | The leaves, one main file each |
| `examples/` | Public, unscored cases from jq-1.8.2's `tests/jq.test`, with jq's outputs ([NOTICE.md](NOTICE.md)) |
| `tools/` | The house's checker: `run.mjs` (stage one), `canon.mjs`, `verify.mjs` and `verify-tree.mjs` (stage two), `gate/` (the quality gate), and the perf lane's `bench-gen.mjs` (the instances), `bench.mjs` (one timed run) and `stats.mjs`. They are part of the image, and a pull request cannot change them |

## Licence

The code here is under the MIT licence ([LICENSE](LICENSE)). [NOTICE.md](NOTICE.md) names the files converted from
jq's tests and carries jq's own notice for them.
