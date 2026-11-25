// The benchmark runner (design/BENCHMARKS.md): the program a perf check times, run once per timed run on one tree (the
// head with a pull request's files laid over it, the head alone, or the frozen anchor). It is house code; the tree's
// src/ is data it runs. It draws one family's instances from a seed (tools/bench-gen.mjs), runs each through the tree's
// `jq(filter, input)` exactly as tools/run.mjs runs a case (runCase: the same records, the same canonical text), and
// writes what the tree answered as one digest:
//
//   node tools/bench.mjs [--tree <dir>] [--input <file>] [--out <file>] [--records <file>]
//   node tools/bench.mjs --family <id> --seed <seed> [--instances <n>] [--mode run|null] [--tree <dir>] [--out <file>]
//                        [--records <file>]
//
//   --tree       the tree whose src/index.js runs (default: the current directory)
//   --input      the run's order, {family, seed, instances, mode} (default: $MAKEFUN_INPUT_DIR/private/bench.json,
//                /input/private/bench.json in a check); never read when --family is given
//   --family, --seed, --instances, --mode
//                the order on the command line instead, for a local run (instances default to the family's count in
//                design/bench.json, mode to run)
//   --out        the file written (default: $MAKEFUN_OUTPUT_DIR/bench.json, /output/bench.json in a check)
//   --records    also write every record's text, one a line, to this file (a local run's diagnosis; a check never
//                passes it)
//
// The file written:
//
//   {"schema": "spec-jq/bench-run/v1", "family": "<id>", "seed": "<seed>", "mode": "run" | "null",
//    "instances": N, "outputs_sha256": "<hex>" | null}
//
// outputs_sha256 is the sha256 (hex) of the canonical text (tools/canon.mjs) of the ordered array of every record: one
// record an instance, in instance order, and for a cold-start family one record a program, instance by instance. Two
// trees whose digests are equal answered every instance alike, errors included.
//
// The modes:
//
//   run    a warm family imports the tree's src/index.js once, in this thread, then runs instance after instance; a
//          cold-start family runs each instance in a fresh worker thread, which imports src/index.js and runs the
//          instance's programs (so every instance pays the whole load). A tree that cannot load (or exports no
//          function `jq`) gives every record {o: [], e: "spec-jq: internal: <String(err)>"}, as run.mjs's does
//   null   everything a run does but the tree: the same instances drawn, the same workers started and joined for a
//          cold-start family, and neither the tree's import nor any jq call. outputs_sha256 is null. Its time is the
//          control a check subtracts from every run
//
// What a run takes is measured outside it, as CPU time of the whole process: this program reads no clock, and nothing
// it writes depends on time. It sets no budget of its own either: a tree that loops forever runs into the wall of the
// run that times it. It exits 0 once the file is written; 1 (writing nothing) on a bad flag, an order that is not
// one, or a family design/bench.json does not list.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { instance, isCold, readDesign, SEED_PATTERN } from './bench-gen.mjs';
import { ENTRY, internalRecord, kindOfRecord, runCase } from './run.mjs';

export const BENCH_RUN_SCHEMA = 'spec-jq/bench-run/v1';
export const MODES = Object.freeze(['run', 'null']);
/** The most instances one run draws. */
export const MAX_INSTANCES = 100_000;

const WORKER_ROLE = 'spec-jq/bench-cold-worker';

function errorText(err) {
  try {
    return String(err);
  } catch {
    return 'a thrown value that has no string';
  }
}

/** The tree's jq, or the record every instance gets when the tree cannot load. */
async function loadTree(entry) {
  try {
    const mod = await import(entry);
    if (typeof mod.jq !== 'function') throw new TypeError(`${ENTRY} exports no function jq`);
    return { jq: mod.jq, dead: null };
  } catch (err) {
    return { jq: null, dead: internalRecord([], errorText(err)) };
  }
}

/** The tree's src/index.js as an import URL. */
export function entryOf(tree) {
  return pathToFileURL(resolve(tree, ENTRY)).href;
}

// ---------------------------------------------------------------------------------------------------------------------
// A cold-start instance, in its worker.

async function coldWorker() {
  const { entry, filters, input, mode } = workerData;
  if (mode !== 'run') {
    parentPort.postMessage({ kind: 'records', records: [] });
    return;
  }
  const { jq, dead } = await loadTree(entry);
  const records = filters.map((filter) => (dead !== null ? dead : runCase(jq, filter, input)));
  parentPort.postMessage({ kind: 'records', records });
}

/** The records of one cold-start instance: a fresh worker, its message, its exit. */
function runCold(entry, inst, mode) {
  return new Promise((resolveRecords) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { role: WORKER_ROLE, entry, filters: inst.filters, input: inst.input, mode },
      stdin: false,
    });
    let records = null;
    const fail = (text) => inst.filters.map(() => internalRecord([], text));
    worker.on('message', (m) => {
      if (records === null && m?.kind === 'records' && Array.isArray(m.records)) records = m.records;
    });
    worker.on('error', (err) => {
      if (records === null) records = fail(err?.code === 'ERR_WORKER_OUT_OF_MEMORY' ? "the instance's worker ran out of memory" : errorText(err));
    });
    worker.on('exit', (code) => {
      resolveRecords(records ?? fail(`the instance's worker exited with code ${code}`));
    });
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// The run.

/**
 * Checks an order {family, seed, instances, mode} against design/bench.json and returns it; throws an Error saying
 * what is wrong.
 */
export function checkOrder(order, design = readDesign()) {
  if (order === null || typeof order !== 'object' || Array.isArray(order)) throw new Error('the order is not an object');
  const { family, seed, instances, mode } = order;
  if (typeof family !== 'string' || !design.families.some((f) => f.id === family)) throw new Error(`no benchmark family ${JSON.stringify(family)} in design/bench.json`);
  isCold(family);
  if (typeof seed !== 'string' || !SEED_PATTERN.test(seed)) throw new Error(`a seed is 1 to 128 of [0-9A-Za-z._-], not ${JSON.stringify(seed)}`);
  if (!Number.isSafeInteger(instances) || instances < 1 || instances > MAX_INSTANCES) throw new Error(`instances is a whole number from 1 to ${MAX_INSTANCES}, not ${JSON.stringify(instances)}`);
  if (!MODES.includes(mode)) throw new Error(`mode is run or null, not ${JSON.stringify(mode)}`);
  return { family, seed, instances, mode };
}

/**
 * Runs one order on the tree under `tree` and resolves to {result, records}: `result` the object bench.json holds,
 * `records` every record's canonical text in order (empty in null mode).
 */
export async function runBench({ tree, family, seed, instances: count, mode }) {
  const order = checkOrder({ family, seed, instances: count, mode });
  const cold = isCold(order.family);
  const entry = entryOf(tree);
  const records = [];
  let jq = null;
  let dead = null;
  if (order.mode === 'run' && !cold) ({ jq, dead } = await loadTree(entry));
  for (let i = 0; i < order.instances; i += 1) {
    const inst = instance(order.family, order.seed, i);
    if (cold) {
      const texts = await runCold(entry, inst, order.mode);
      if (order.mode === 'run') records.push(...texts);
    } else if (order.mode === 'run') {
      records.push(dead !== null ? dead : runCase(jq, inst.filter, inst.input));
    }
  }
  // Each record text is canonical already, so the array's canonical text is the texts joined: the digest streams it.
  let outputs = null;
  if (order.mode === 'run') {
    const hash = createHash('sha256');
    hash.update('[', 'utf8');
    records.forEach((text, i) => hash.update(i === 0 ? text : `,${text}`, 'utf8'));
    hash.update(']', 'utf8');
    outputs = hash.digest('hex');
  }
  const result = { schema: BENCH_RUN_SCHEMA, family: order.family, seed: order.seed, mode: order.mode, instances: order.instances, outputs_sha256: outputs };
  return { result, records };
}

// ---------------------------------------------------------------------------------------------------------------------
// The command line.

const FLAGS = {
  '--tree': 'tree',
  '--input': 'input',
  '--out': 'out',
  '--records': 'records',
  '--family': 'family',
  '--seed': 'seed',
  '--instances': 'instances',
  '--mode': 'mode',
};
const PATHS = new Set(['tree', 'input', 'out', 'records']);
const ORDER_FLAGS = ['seed', 'instances', 'mode'];

/**
 * The run's options from argv (after the script) and the environment: {tree, input, out, records, order}, `order` the
 * command line's {family, seed, instances, mode} (instances still null when not given) or null when the order is read
 * from `input`. Throws an Error on a bad flag.
 */
export function parseArgs(argv, env = process.env, cwd = process.cwd()) {
  const inputDir = env.MAKEFUN_INPUT_DIR ?? '/input';
  const outputDir = env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const given = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = FLAGS[argv[i]];
    if (!key) throw new Error(`unknown argument ${argv[i]}`);
    if (Object.hasOwn(given, key)) throw new Error(`${argv[i]} given twice`);
    const value = argv[i + 1];
    if (value === undefined || value.length === 0) throw new Error(`${argv[i]} takes a value`);
    given[key] = PATHS.has(key) ? resolve(cwd, value) : value;
  }
  const opts = {
    tree: given.tree ?? cwd,
    input: given.input ?? join(inputDir, 'private', 'bench.json'),
    out: given.out ?? join(outputDir, 'bench.json'),
    records: given.records ?? null,
    order: null,
  };
  if (given.family === undefined) {
    const stray = ORDER_FLAGS.find((k) => given[k] !== undefined);
    if (stray) throw new Error(`--${stray} goes with --family`);
    return opts;
  }
  if (given.input !== undefined) throw new Error('--input and --family exclude each other');
  if (given.seed === undefined) throw new Error('--family takes a --seed');
  if (given.instances !== undefined && !/^[1-9][0-9]{0,8}$/.test(given.instances)) throw new Error('--instances takes a positive whole number');
  opts.order = {
    family: given.family,
    seed: given.seed,
    instances: given.instances === undefined ? null : Number(given.instances),
    mode: given.mode ?? 'run',
  };
  return opts;
}

/** The order a run carries out: the command line's (instances defaulted from design/bench.json) or the input file's. */
export function orderOf(opts, design = readDesign()) {
  if (opts.order !== null) {
    const fam = design.families.find((f) => f.id === opts.order.family);
    const instances = opts.order.instances ?? fam?.instances;
    return checkOrder({ ...opts.order, instances }, design);
  }
  let text;
  try {
    text = readFileSync(opts.input, 'utf8');
  } catch {
    throw new Error(`cannot read the order ${opts.input}`);
  }
  let order;
  try {
    order = JSON.parse(text);
  } catch {
    throw new Error(`the order ${opts.input} is not JSON text`);
  }
  return checkOrder(order, design);
}

function refuse(why) {
  process.stderr.write(`bench.mjs: ${why}\n`);
  process.stderr.write(
    'usage: node tools/bench.mjs [--tree <dir>] [--input <file>] [--out <file>] [--records <file>]\n' +
      '       node tools/bench.mjs --family <id> --seed <seed> [--instances <n>] [--mode run|null] [--tree <dir>] [--out <file>] [--records <file>]\n',
  );
  process.exit(1);
}

async function main() {
  let opts;
  let order;
  try {
    opts = parseArgs(process.argv.slice(2));
    order = orderOf(opts);
  } catch (err) {
    refuse(err instanceof Error ? err.message : String(err));
  }
  const { result, records } = await runBench({ tree: opts.tree, ...order });
  mkdirSync(dirname(opts.out), { recursive: true });
  writeFileSync(opts.out, `${JSON.stringify(result)}\n`);
  if (opts.records !== null) {
    mkdirSync(dirname(opts.records), { recursive: true });
    writeFileSync(opts.records, records.map((t) => `${t}\n`).join(''));
  }
  let tally = 'no jq calls';
  if (result.mode === 'run') {
    const counts = { o: 0, e: 0, c: 0, t: 0, x: 0 };
    for (const text of records) {
      const kind = kindOfRecord(text);
      if (kind) counts[kind] += 1;
    }
    tally = `${records.length} records: ${counts.o} outputs, ${counts.e} errors, ${counts.c} compile errors, ${counts.x} past the output cap`;
  }
  process.stdout.write(`spec-jq bench: ${result.family} seed ${result.seed}, ${result.mode} mode, ${result.instances} instances, ${tally}; written to ${opts.out}\n`);
}

if (!isMainThread && workerData?.role === WORKER_ROLE) await coldWorker();
else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
