// The campaign's run_cmd, stage one of a check (`node tools/run.mjs`, run in the working tree: this repository's head
// with the submitted files laid over it). It is house code; the tree's src/ is data it runs. It reads every case under
// the cases directory, runs each through the tree's public API, `jq(filter, input)` of src/index.js, and writes
// result.json (DESIGN.md "The public API"; the case record below):
//
//   node tools/run.mjs [--tree <dir>] [--cases <dir>] [--out <file>]
//                      [--budget-ms <n>] [--load-ms <n>] [--total-ms <n>] [--memory-mb <n>]
//
//   --tree    the working tree whose src/index.js runs (default: the current directory)
//   --cases   a directory holding JSON files, each a JSON array of cases {id, leaf, filter, input}, read at any depth
//             (default: $MAKEFUN_INPUT_DIR/private/cases, the case store's `cases/v<N>/<leaf>.json` inputs in a check)
//   --out     the file written (default: $MAKEFUN_OUTPUT_DIR/result.json; a check's /input and /output otherwise)
//
// The flags let a local run use the same runner as the check. A case's record, before its
// canonical encoding (tools/canon.mjs), is exactly one of
//
//   {o: [outputs]}             every output, no error
//   {o: [outputs], e: value}   the outputs before a runtime error, and the error's value: a thrown Error named
//                              `JqError` gives its `.value`; any other throw (a non-Jq error, an output or a value that
//                              is not JSON, a jq() that returns no iterator) gives "spec-jq: internal: <String(err)>"
//   {c: true}                  a thrown Error named `JqCompileError`, at the call or at any next()
//   {t: true}                  the case's budget hit: past BUDGET_MS of wall time, or past the worker's heap (a huge
//                              allocation); also every case left when the run passes TOTAL_MS, and every case once the
//                              tree's src/index.js cannot load within LOAD_MS
//   {o: [first 64], x: true}   a 65th output came
//
// and a tree whose src/index.js throws as it loads (or exports no function `jq`) gives every case
// {o: [], e: "spec-jq: internal: <String(err)>"}. The cases run one at a time in the order of their ids (sorted by UTF-16
// code units) in one worker thread, which loads the tree once and is replaced by a fresh one only after a case it ran
// was stopped (or it died): a tree's module state can carry from one case to the next, as in any long-lived jq. This
// thread never calls the tree's code itself. The file written:
//
//   {"schema": "spec-jq/result/v1", "cases_seen": N, "records": {"<case id>": "<canonical record text>"}}
//
// It exits 0 once the file is written, whatever the records say; 1 (writing nothing) on a bad flag or a cases
// directory that is not a set of case arrays with distinct ids.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { canonical } from './canon.mjs';

export const RESULT_SCHEMA = 'spec-jq/result/v1';
/** The most outputs a case's record holds; a 65th output makes it {o: [first 64], x: true}. */
export const MAX_OUTPUTS = 64;
/** The wall time one case may take, in milliseconds, before its worker is stopped and the case is {t: true}. */
export const BUDGET_MS = 5_000;
/** The wall time a fresh worker may take to start and load the tree's src/index.js. */
export const LOAD_MS = 30_000;
/** The wall time of the whole run: every case not yet run once it has passed is {t: true}, so the file is written
 *  inside the check's wall (run_cmd passes a --total-ms that fits it). */
export const TOTAL_MS = 600_000;
/** The worker's old-generation heap, in MiB: an allocation past it stops the worker and the case is {t: true}. */
export const MEMORY_MB = 1024;
/** Where the tree's public API is, under the tree. */
export const ENTRY = join('src', 'index.js');
/** What a thrown error's `name` reads for each kind (DESIGN.md "The public API": told apart by name alone). */
export const COMPILE_ERROR = 'JqCompileError';
export const RUNTIME_ERROR = 'JqError';
export const INTERNAL_PREFIX = 'spec-jq: internal: ';

const WORKER_ROLE = 'spec-jq/run-case-worker';
const TIMED_OUT = canonical({ t: true });
const COMPILE_FAILED = canonical({ c: true });

// ---------------------------------------------------------------------------------------------------------------------
// One case, run in the worker.

function nameOf(err) {
  try {
    return err !== null && (typeof err === 'object' || typeof err === 'function') ? err.name : undefined;
  } catch {
    return undefined;
  }
}

function errorText(err) {
  try {
    return String(err);
  } catch {
    return 'a thrown value that has no string';
  }
}

/** {o: outputs, e: "spec-jq: internal: <text>"}, outputs already canonical texts. */
export function internalRecord(outputs, text) {
  return `{"e":${canonical(INTERNAL_PREFIX + text)},"o":[${outputs.join(',')}]}`;
}

function errorRecord(outputs, err) {
  const name = nameOf(err);
  if (name === COMPILE_ERROR) return COMPILE_FAILED;
  if (name === RUNTIME_ERROR) {
    let value;
    try {
      value = canonical(err.value);
    } catch (bad) {
      return internalRecord(outputs, `the JqError's value: ${errorText(bad)}`);
    }
    return `{"e":${value},"o":[${outputs.join(',')}]}`;
  }
  return internalRecord(outputs, errorText(err));
}

function iteratorOf(result) {
  if (result !== null && typeof result === 'object' && typeof result.next === 'function') return result;
  if (result !== null && result !== undefined && typeof result[Symbol.iterator] === 'function') return result[Symbol.iterator]();
  throw new TypeError('jq() returned no iterator');
}

/**
 * The canonical record text of one case: `jq(filter, input)` iterated in this thread, up to one output past
 * MAX_OUTPUTS. The caller bounds its time and heap (the worker); this function never throws.
 */
export function runCase(jq, filter, input) {
  const outputs = [];
  try {
    const it = iteratorOf(jq(filter, input));
    for (;;) {
      const step = it.next();
      if (step.done) break;
      if (outputs.length === MAX_OUTPUTS) return `{"o":[${outputs.join(',')}],"x":true}`;
      outputs.push(canonical(step.value));
    }
  } catch (err) {
    try {
      return errorRecord(outputs, err);
    } catch (worse) {
      return internalRecord(outputs, errorText(worse));
    }
  }
  return `{"o":[${outputs.join(',')}]}`;
}

async function workerMain() {
  let jq;
  try {
    const mod = await import(workerData.entry);
    jq = mod.jq;
    if (typeof jq !== 'function') throw new TypeError(`${ENTRY} exports no function jq`);
  } catch (err) {
    parentPort.postMessage({ kind: 'load-error', text: errorText(err) });
    return;
  }
  parentPort.on('message', (c) => {
    parentPort.postMessage({ kind: 'record', id: c.id, text: runCase(jq, c.filter, c.input) });
  });
  parentPort.postMessage({ kind: 'ready' });
}

// ---------------------------------------------------------------------------------------------------------------------
// The worker's keeper, in the main thread.

/**
 * Runs cases on one tree, one at a time, each in the current worker under the budget; a worker stopped or dead is
 * replaced by a fresh one at the next case. `close()` ends the worker.
 */
export class CaseRunner {
  constructor({ tree, budgetMs = BUDGET_MS, loadMs = LOAD_MS, memoryMb = MEMORY_MB, onOutput = null }) {
    this.entry = pathToFileURL(resolve(tree, ENTRY)).href;
    this.budgetMs = budgetMs;
    this.loadMs = loadMs;
    this.memoryMb = memoryMb;
    this.onOutput = onOutput;
    this.seat = null;
    /** Once the tree cannot load: the record every remaining case gets. */
    this.dead = null;
    /** How many workers were started. */
    this.started = 0;
  }

  spawn() {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { role: WORKER_ROLE, entry: this.entry },
      resourceLimits: { maxOldGenerationSizeMb: this.memoryMb },
      stdin: false,
      stdout: true,
      stderr: true,
    });
    this.started += 1;
    // What the tree prints is its own: passed to this process's stderr (stdout is the check's step lines), or to the
    // caller's sink.
    for (const stream of [worker.stdout, worker.stderr]) {
      if (this.onOutput) stream.on('data', (chunk) => this.onOutput(chunk));
      else stream.pipe(process.stderr, { end: false });
    }
    const seat = { worker, waiter: null, gone: false };
    const settle = (event) => {
      const waiter = seat.waiter;
      seat.waiter = null;
      if (waiter) waiter(event);
    };
    worker.on('message', (m) => settle({ kind: 'message', m }));
    worker.on('error', (err) => {
      seat.gone = true;
      settle({ kind: 'error', err });
    });
    worker.on('exit', (code) => {
      seat.gone = true;
      settle({ kind: 'exit', code });
    });
    return seat;
  }

  /** The seat's next event, or {kind: 'timeout'} after `ms`. */
  next(seat, ms) {
    return new Promise((resolveEvent) => {
      const timer = setTimeout(() => {
        seat.waiter = null;
        resolveEvent({ kind: 'timeout' });
      }, ms);
      seat.waiter = (event) => {
        clearTimeout(timer);
        resolveEvent(event);
      };
    });
  }

  async drop() {
    const seat = this.seat;
    this.seat = null;
    if (!seat) return;
    seat.gone = true;
    seat.waiter = null;
    await seat.worker.terminate();
  }

  /** A live, loaded worker in this.seat; false (with this.dead set) when the tree cannot load. */
  async ready() {
    if (this.seat && !this.seat.gone) return true;
    await this.drop();
    this.seat = this.spawn();
    const event = await this.next(this.seat, this.loadMs);
    if (event.kind === 'message' && event.m?.kind === 'ready') return true;
    if (event.kind === 'message' && event.m?.kind === 'load-error') this.dead = internalRecord([], String(event.m.text));
    else if (event.kind === 'error' && event.err?.code !== 'ERR_WORKER_OUT_OF_MEMORY') this.dead = internalRecord([], errorText(event.err));
    else this.dead = TIMED_OUT;
    await this.drop();
    return false;
  }

  /** The canonical record text of one case {id, filter, input}. */
  async run(c) {
    if (this.dead !== null || !(await this.ready())) return this.dead;
    const seat = this.seat;
    seat.worker.postMessage({ id: c.id, filter: c.filter, input: c.input });
    const event = await this.next(seat, this.budgetMs);
    if (event.kind === 'message' && event.m?.kind === 'record' && event.m.id === c.id && typeof event.m.text === 'string') return event.m.text;
    await this.drop();
    if (event.kind === 'timeout') return TIMED_OUT;
    if (event.kind === 'error') return event.err?.code === 'ERR_WORKER_OUT_OF_MEMORY' ? TIMED_OUT : internalRecord([], errorText(event.err));
    if (event.kind === 'exit') return internalRecord([], `the case's worker exited with code ${event.code}`);
    return internalRecord([], "the case's worker answered out of turn");
  }

  async close() {
    await this.drop();
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The cases, and the run.

function jsonFilesUnder(dir) {
  const out = [];
  const stack = [dir];
  while (stack.length > 0) {
    const d = stack.pop();
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, entry.name);
      if (entry.isDirectory()) stack.push(p);
      else if (entry.isFile() && entry.name.endsWith('.json')) out.push(p);
    }
  }
  return out.sort();
}

/**
 * Every case under `dir` (each .json file at any depth a JSON array of {id, filter, input, ...}), sorted by id. Throws
 * an Error naming the file on a file that is not such an array, or an id held twice.
 */
export function readCases(dir) {
  const byId = new Map();
  for (const file of jsonFilesUnder(dir)) {
    let list;
    try {
      list = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      throw new Error(`${file} is not JSON text`);
    }
    if (!Array.isArray(list)) throw new Error(`${file} is not a JSON array of cases`);
    list.forEach((c, i) => {
      if (c === null || typeof c !== 'object' || Array.isArray(c)) throw new Error(`${file} [${i}] is not a case object`);
      if (typeof c.id !== 'string' || c.id.length === 0) throw new Error(`${file} [${i}] has no string id`);
      if (typeof c.filter !== 'string') throw new Error(`${file} case ${c.id} has no string filter`);
      if (!Object.hasOwn(c, 'input')) throw new Error(`${file} case ${c.id} has no input`);
      if (byId.has(c.id)) throw new Error(`case ${c.id} is held twice (${byId.get(c.id).file} and ${file})`);
      byId.set(c.id, { id: c.id, filter: c.filter, input: c.input, file });
    });
  }
  return [...byId.keys()].sort().map((id) => {
    const { file: _file, ...c } = byId.get(id);
    return c;
  });
}

/**
 * Runs `cases` on the tree under `tree`, in the order given, and resolves to the result object
 * {schema, cases_seen, records} (records' keys in that order). Options: budgetMs, loadMs, totalMs, memoryMb, onOutput.
 */
export async function runCases(tree, cases, { totalMs = TOTAL_MS, ...opts } = {}) {
  const runner = new CaseRunner({ tree, ...opts });
  const records = Object.create(null);
  const t0 = Date.now();
  try {
    for (const c of cases) {
      records[c.id] = Date.now() - t0 > totalMs ? TIMED_OUT : await runner.run(c);
    }
  } finally {
    await runner.close();
  }
  return { schema: RESULT_SCHEMA, cases_seen: cases.length, records };
}

/** Reads the cases under `casesDir`, runs them on `tree` and resolves to the result object. */
export async function runTree({ tree, casesDir, ...opts }) {
  return runCases(tree, readCases(casesDir), opts);
}

/** A record text's kind for the summary line: o, e, c, t or x; null for a text that is no record. */
export function kindOfRecord(text) {
  let r;
  try {
    r = JSON.parse(text);
  } catch {
    return null;
  }
  if (r === null || typeof r !== 'object' || Array.isArray(r)) return null;
  if (r.c === true) return 'c';
  if (r.t === true) return 't';
  if (r.x === true) return 'x';
  if (!Array.isArray(r.o)) return null;
  return Object.hasOwn(r, 'e') ? 'e' : 'o';
}

const FLAGS = {
  '--tree': 'tree',
  '--cases': 'casesDir',
  '--out': 'out',
  '--budget-ms': 'budgetMs',
  '--load-ms': 'loadMs',
  '--total-ms': 'totalMs',
  '--memory-mb': 'memoryMb',
};
const NUMERIC = new Set(['budgetMs', 'loadMs', 'totalMs', 'memoryMb']);

/** The run's options from argv (after the script) and the environment; throws an Error on a bad flag. */
export function parseArgs(argv, env = process.env, cwd = process.cwd()) {
  const input = env.MAKEFUN_INPUT_DIR ?? '/input';
  const output = env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const opts = { tree: cwd, casesDir: join(input, 'private', 'cases'), out: join(output, 'result.json') };
  const seen = new Set();
  for (let i = 0; i < argv.length; i += 2) {
    const key = FLAGS[argv[i]];
    if (!key) throw new Error(`unknown argument ${argv[i]}`);
    if (seen.has(key)) throw new Error(`${argv[i]} given twice`);
    seen.add(key);
    const value = argv[i + 1];
    if (value === undefined || value.length === 0) throw new Error(`${argv[i]} takes a value`);
    if (NUMERIC.has(key)) {
      if (!/^[1-9][0-9]{0,8}$/.test(value)) throw new Error(`${argv[i]} takes a positive whole number`);
      opts[key] = Number(value);
    } else {
      opts[key] = resolve(cwd, value);
    }
  }
  return opts;
}

function refuse(why) {
  process.stderr.write(`run.mjs: ${why}\n`);
  process.stderr.write(`usage: node tools/run.mjs [--tree <dir>] [--cases <dir>] [--out <file>] [--budget-ms <n>] [--load-ms <n>] [--total-ms <n>] [--memory-mb <n>]\n`);
  process.exit(1);
}

async function main() {
  let opts;
  let cases;
  try {
    opts = parseArgs(process.argv.slice(2));
    cases = readCases(opts.casesDir);
  } catch (err) {
    refuse(err instanceof Error ? err.message : String(err));
  }
  const { out, casesDir: _casesDir, tree, ...runOpts } = opts;
  const result = await runCases(tree, cases, runOpts);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(result)}\n`);
  const counts = { o: 0, e: 0, c: 0, t: 0, x: 0 };
  for (const text of Object.values(result.records)) {
    const kind = kindOfRecord(text);
    if (kind) counts[kind] += 1;
  }
  process.stdout.write(
    `spec-jq: ${result.cases_seen} cases: ${counts.o} outputs, ${counts.e} errors, ${counts.c} compile errors, ` +
      `${counts.t} past the budget, ${counts.x} past ${MAX_OUTPUTS} outputs; written to ${out}\n`,
  );
}

if (!isMainThread && workerData?.role === WORKER_ROLE) await workerMain();
else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
