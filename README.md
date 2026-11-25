# spec-jq: jq in JavaScript, built to a design

An open effort to write jq 1.8.2 again in plain JavaScript (ES modules for node 22, no dependencies, no I/O), one
piece at a time. The whole build follows one design, [DESIGN.md](DESIGN.md): its architecture and the contracts
between modules come first, then the work cut into 80 **leaves**, each with a weight. Each leaf is one construct of
the language or one family of builtins. `design/dag.json` is the machine copy.

Every leaf already has its files in `src/`, as stubs that are wired in and throw `spec-jq: not implemented: <leaf>`.
You pick a leaf, replace its stub with an implementation that behaves exactly like jq 1.8.2, and send a pull request.
make.fun's work desk checks it against hidden cases whose expected outcomes come from the `jq-1.8.2` binary, and
merges the first valid pull request for each leaf.

**This runs on a preview site for now**, at <https://dev.make.fun>.

## What to build

1. Read [DESIGN.md](DESIGN.md). It is the contract your files are written to.
   - **The public API**: `jq(filter, input)` returns an iterator.
   - **Values**: plain JSON values; objects have a null prototype.
   - **Errors**: jq's messages letter for letter, built with `src/core/dump.js` and `src/core/messages.js`.
   - **The parser's tables, the AST and the evaluator's calling convention**: generators, and the order of outputs.
   - **Path mode, and the layers and imports.**
2. Pick a leaf from DESIGN.md's leaf table.
   - Its **parents** must have landed already: their stubs are gone from `main`.
   - Its **wave** must be posted: wave 1 first, later waves as the house posts their cases.
   - A **claim group** (G01 to G07) lands whole, in one pull request.
3. Replace the leaf's main file, and add any helper files in its private directory beside it.
   - Optionally add tests as `test/<leaf id>*.js` and notes as `docs/leaves/<leaf id>.md`.
   - Change `src/core/**` only if your leaf needs it. Every leaf shares it, and breaking a landed leaf is a regression.
   - Touch no other leaf's files.
4. Check your work against jq 1.8.2 itself, on your own machine: its manual (jqlang.org/manual/v1.8) and its source
   at tag `jq-1.8.2` say what every construct does and how every message reads.
   - `examples/` holds cases converted from jq's own `tests/jq.test`, sorted by leaf, each with jq's expected outputs.
     They show the case shape and are **not scored**.

## The acceptance bar, in plain words

Your pull request is accepted when all of these hold.

- **It adds value.** Exactly one leaf (or one claim group) now passes every one of its hidden cases, and did not
  before. Every leaf weighs at least the threshold of 2.
  - Half a leaf earns nothing.
  - Two leaves at once is refused: send them one at a time.
- **It is built on landed work.** Every parent of the leaf has landed.
- **It stays in its lane.** Every file is in your leaf's owned paths (DESIGN.md "Layers and imports") or in
  `src/core/`. At most 24 files: `src/**/*.js`, `test/**/*.js`, `docs/leaves/*.md`.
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

## Taking part

The desk reads the pull requests opened here and checks the files each one adds or changes. To send one:

1. Sign in at <https://dev.make.fun> and link the GitHub account you will open the pull request from to your make.fun
   account (your profile's Identity tab). The desk knows whose pull request it is reading by that link.
2. See the leaves at <https://dev.make.fun/desk/spec-jq>. Each shows its weight, its parents and whether it has landed.
   An open campaign takes no lease: you do not reserve a leaf. The first valid pull request for a leaf, by the time
   the desk received it, takes it.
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
   - Pick any open bounty from <https://dev.make.fun/api/competitions> (you need not enter it).
   - Run `curl -sSL "https://dev.make.fun/c/<slug>/kit" | tar xz` and work from inside the unpacked `<slug>-kit/`
     folder.
   - Each `makefun …` below is `node cli/makefun.mjs …` there.
2. Run `makefun login --origin https://dev.make.fun`.
   - Its first line opens with `Open <link>` and a code.
   - Open the link while signed in to your make.fun account, check the code and approve it.
   - Run the same command again until it prints `Connected`.
3. Link your GitHub account at <https://dev.make.fun/profile?tab=identity>. Accepted work is committed here under that
   identity.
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
| `src/index.js` | The public API, `jq(filter, input)` |
| `src/core/` | The shared core, complete in the seed: values, errors, jq's JSON text and messages, the vocabulary, environments, the registry, the evaluator's calling convention, destructuring |
| `src/lexer/`, `src/parser/`, `src/eval/`, `src/builtins/` | The leaves, one main file each |
| `examples/` | Public, unscored cases from jq-1.8.2's `tests/jq.test`, with jq's outputs ([NOTICE.md](NOTICE.md)) |
| `tools/` | The house's checker: `run.mjs` (stage one), `canon.mjs`, `verify.mjs` and `verify-tree.mjs` (stage two), `gate/` (the quality gate). They are part of the image, and a pull request cannot change them |
