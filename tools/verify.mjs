// The campaign's verify_cmd, stage two of a check (`node tools/verify.mjs`), run by the desk's trusted stage in the
// image's own /base: it never runs the submission. It reads $MAKEFUN_INPUT_DIR (the desk's /input):
//
//   job.json            the desk's job: `cases` {version, sha256} (the campaign's `cases: store`), `base.passing`
//                       {cases_version, ids} (verify_reads `passing`: the pass set the desk holds for the pinned head),
//                       `submission.files` [{path, sha256, bytes}] (verify_reads `files`), `result_path`
//   expect.json         the composed case set's expect at job.cases.version: {<case id>: {leaf, sha256}}, `leaf` null
//                       on a pool case
//   export/<result>     what tools/run.mjs wrote in stage one (spec-jq/result/v1): of it this stage takes the record
//                       texts alone, and digests each itself; `cases_seen` and anything else it says is never believed
//   files/<path>        the submission's authentic bytes, each checked against job.submission's digest
//   head/<path>         the pinned staged head's tree (verify_reads `head`); with no staged head, the image's /base
//
// and this image's own design/dag.json (BASE, the directory above tools/), and MAKEFUN_MIN_WEIGHT (default '2'), the
// value threshold. THE VERDICT (DESIGN.md "What a pull request must meet"), each line tried in this order:
//
//   P     = { case : sha256(records[case]) == expect[case].sha256 }
//   B     = job.base.passing.ids                                   FAULT verify_fault: absent, or another cases_version
//   Delta = { leaf : cases(leaf) non-empty, all in P, not all in B }   (pool cases never in a leaf's cases)
//   some id of B not in P                                          REJECTED wrong_output (a regression)
//   Delta empty, a leaf partly newly passing                       REJECTED test_failed
//   Delta empty                                                    REJECTED not_reproduced
//   Delta neither one ungrouped leaf nor exactly one group         REJECTED not_isolated
//   weight(Delta) < MAKEFUN_MIN_WEIGHT                             REJECTED not_reproduced (below the value threshold)
//   a parent of Delta not fully in B                               REJECTED out_of_scope
//   a submitted path outside owns(Delta) and core_globs            REJECTED out_of_scope
//   the static gate fails (gate/gate.mjs)                          REJECTED policy_violation
//   else ACCEPTED, dedup_key `leaf:<id>` | `group:<id>`, measured_class `w<weight>`
//
// A job, expect or design it cannot read is FAULT (verify_fault for the job and the design, expect_invalid for the
// expect); a submitted file whose bytes are not the job's is FAULT verify_fault. It prints exactly two machine lines,
// MANIFEST then VERDICT, and exits 0 ACCEPTED, 1 REJECTED, 3 FAULT; everything else (the gate's tools included) goes
// to stderr. The MANIFEST: {schema, passing (sorted P), cases_version, delta, weight, gate, audit}: the desk reads
// `passing` and `cases_version` off an ACCEPTED one as the pass set of the head that verdict settles.
//
// THE PERF LANE (design/BENCHMARKS.md). A submission naming a PERF_CLAIM_GLOB path (`docs/perf/<family id>.md`) is a
// perf claim on that family of design/bench.json (spec-jq/bench/v1); one naming none is a leaf submission, judged by
// the table above alone, whatever the job or the image says of benchmarks. A perf claim reads job.bench
// (makefun/desk-bench/v1: the house's host-side readings, written by the desk, never by the submission, each run's CPU
// `cpu_us` and wall `wall_us`): heats, each timing the claimed family's anchor, head, candidate and null arms in its
// counted rounds 1..rounds, and its own guard families (heat.guard_families, a sorted subset of the other families;
// job.bench.guard_families is their union over the heats, at most MAX_GUARDS) in the head, candidate and null arms in
// rounds 1..heat.guard_rounds. It reads the house constants MAKEFUN_MIN_SPEEDUP (default '1.10'),
// MAKEFUN_GUARD_SLOWDOWN ('1.03'), MAKEFUN_BENCH_HEATS ('2') and MAKEFUN_DODGE_RATIO ('1.15'). Per heat and family
// every run counts net of the pooled median of that family's null runs; each arm's Yuen trimmed mean (trim BENCH_TRIM)
// and one-sided 95% interval, and the ratios' Fieller lower bounds, are tools/stats.mjs's. s_head is the lower bound of
// head time over candidate time on the claimed family; k(s) = floor(ln s / ln tier_ratio) of a speed-up over the
// anchor, k_head the anchor/head point ratio's (the most over the heats, counted from 0: never below t0) and k_cand
// the anchor/candidate lower bound's (the least over the heats). THE GUARD is paired and pooled: per guard family,
// every round of every heat guarding it, the candidate's net run less MAKEFUN_GUARD_SLOWDOWN × the head's of the same
// round and heat, and Yuen's one-sample test of that difference (stats.mjs pairedSlowerOf) at the one-sided level
// bonferroniLevel(GUARD_FAMILY_ALPHA, the number of guard families): a check makes one guard test a family, once its
// heats are in, family-wise at 10% at the margin however many it makes (an honest claim, its guards equal, is refused
// far less often). THE WALL is each heat's median wall_us / cpu_us of the claimed family's candidate runs against its
// head runs'. Each line in order:
//
//   design/bench.json absent                                      REJECTED out_of_scope (the image has no perf lane)
//   design/bench.json off its schema, a house constant off its    FAULT verify_fault
//     grammar
//   some id of B not in P                                         REJECTED wrong_output (a regression)
//   more than one claim path                                      REJECTED not_isolated
//   Delta non-empty (a perf claim newly completes no leaf)        REJECTED not_isolated
//   the claim's family id not a family of the design              REJECTED out_of_scope
//   the static gate fails                                         REJECTED policy_violation (before the readings: the
//                                                                   desk's pre-judge, handed none, refuses it)
//   job.bench absent, off its shape, or of another family         FAULT verify_fault
//   a head, anchor or null run not ok, the head's outputs not     FAULT verify_fault (the house's arms are not a
//     one digest, an anchor's not the head's, a timed arm at 0 µs   measurement)
//     of CPU or of wall
//   a candidate run not ok, or its outputs_sha256 not the head    REJECTED wrong_output
//     arm's for that family and heat
//   the claimed family's net anchor time under SPEED_LEAD_TICKS   FAULT verify_fault (the house owes a bigger family)
//     ticks of job.bench.tick_us
//   a leaf the family needs not fully in B                        REJECTED out_of_scope
//   the candidate's median wall/CPU on the claimed family past    REJECTED policy_violation (time slept off the
//     MAKEFUN_DODGE_RATIO × the head's in a heat                    tick-sampled CPU clock is no speed-up)
//   s_head < MAKEFUN_MIN_SPEEDUP in a heat                        REJECTED not_reproduced (below the improvement
//                                                                   threshold)
//   k_cand - k_head < 1 (so k_cand >= 1)                          REJECTED not_reproduced (crosses no new tier)
//   fewer heats than MAKEFUN_BENCH_HEATS, each passing            FAULT verify_fault, detail CONFIRM_DETAIL, MANIFEST
//                                                                   bench.confirm_needed true: the desk runs a
//                                                                   confirm heat and checks again
//   a guard family's paired test refuses (the candidate slower    REJECTED test_failed
//     than MAKEFUN_GUARD_SLOWDOWN × the head at its level)
//   else ACCEPTED, dedup_key `perf:<family>:t<k>` (k the candidate's tier), measured_class by the tiers crossed past
//   the head's (k_cand - k_head): 1 w2, 2 w3, 3-4 w5, 5 or more w8
//
// A perf claim's MANIFEST adds `bench`: per heat its guard families and guard rounds, per family it times the null
// control and each arm's timing (trimmed means and interval bounds, net), s_head, k_head, k_cand, the tiers crossed and
// the claimed family's wall over CPU; `guards`, each guard family's paired test (its heats, pairs, level, t, the
// difference's trimmed mean and half-width, the point slowdown, ok); then the heats' k_head, k_cand, tiers_crossed and
// confirm_needed.

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isGlob, pathMatches } from './gate/globs.mjs';
import { bonferroniLevel, fractionAboveVs, fractionOf, medianUs, netOf, pairedSlowerOf, rational, ratioLow, ratioLowVs, ratioPoint, tierOfLow, tierOfPoint, timingOf, wallCpuMedian } from './stats.mjs';

export const MANIFEST_SCHEMA = 'spec-jq/verify/v1';
export const RESULT_SCHEMA = 'spec-jq/result/v1';
export const DAG_SCHEMA = 'spec-jq/dag/v1';
export const DEFAULT_MIN_WEIGHT = '2';
/** The image's own /base: this repository, the directory above tools/. */
export const BASE = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const EXIT = { ACCEPTED: 0, REJECTED: 1, FAULT: 3 };
const SHA_RE = /^[0-9a-f]{64}$/;
const LEAF_RE = /^L[0-9]{2}-[a-z0-9-]+$/;
const GROUP_RE = /^G[0-9]{2}-[a-z0-9-]+$/;
const CASE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;
const PATH_SEGMENT_RE = /^[A-Za-z0-9._@+=,-]+$/;
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrings = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string');
const posInt = (v) => Number.isSafeInteger(v) && v > 0;

export function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

/** A JSON file's value and its bytes' sha256. Throws when it cannot be read or parsed. */
export function readJson(path) {
  const bytes = readFileSync(path);
  return { value: JSON.parse(bytes.toString('utf8')), sha256: sha256(bytes) };
}

/** Why `dag` is not a design/dag.json this verifier reads (DESIGN.md "Leaves"), or null when it is one. */
export function dagIssue(dag) {
  if (!isObject(dag) || dag.schema !== DAG_SCHEMA) return `the design is not ${DAG_SCHEMA}`;
  if (!isStrings(dag.layers) || dag.layers.length === 0 || new Set(dag.layers).size !== dag.layers.length) return 'the design names no layers, or one twice';
  if (!Array.isArray(dag.core_globs) || !dag.core_globs.every(isGlob)) return "the design's core_globs are off the glob grammar";
  if (!isObject(dag.classes) || !Object.values(dag.classes).every(posInt)) return "the design's classes are not weights";
  if (!Array.isArray(dag.leaves) || dag.leaves.length === 0 || !Array.isArray(dag.groups)) return 'the design holds no leaves or no groups';
  const leaves = new Map();
  for (const l of dag.leaves) {
    if (!isObject(l) || typeof l.id !== 'string' || !LEAF_RE.test(l.id) || leaves.has(l.id)) return 'a leaf of the design has no id of its own';
    if (!posInt(l.weight) || !dag.layers.includes(l.layer)) return `leaf ${l.id} has no weight or no layer of the design`;
    if (!Array.isArray(l.owns) || l.owns.length === 0 || !l.owns.every(isGlob)) return `leaf ${l.id} owns no paths of the glob grammar`;
    if (!isStrings(l.parents) || !(l.group === null || (typeof l.group === 'string' && GROUP_RE.test(l.group)))) return `leaf ${l.id} has no parents list or a group off its shape`;
    leaves.set(l.id, l);
  }
  for (const l of leaves.values()) {
    if (l.parents.some((p) => !leaves.has(p) || p === l.id)) return `leaf ${l.id} names a parent the design does not hold`;
    if (l.group === null && dag.classes[`w${l.weight}`] !== l.weight) return `leaf ${l.id}'s class w${l.weight} is not among the design's classes`;
  }
  const groups = new Set();
  for (const g of dag.groups) {
    if (!isObject(g) || typeof g.id !== 'string' || !GROUP_RE.test(g.id) || groups.has(g.id)) return 'a group of the design has no id of its own';
    groups.add(g.id);
    const members = [...leaves.values()].filter((l) => l.group === g.id).map((l) => l.id).sort();
    if (!isStrings(g.leaves) || g.leaves.length === 0 || JSON.stringify([...g.leaves].sort()) !== JSON.stringify(members)) return `group ${g.id}'s leaves are not the leaves naming it`;
    const sum = members.reduce((s, id) => s + leaves.get(id).weight, 0);
    if (dag.classes[`w${sum}`] !== sum) return `group ${g.id}'s class w${sum} is not among the design's classes`;
  }
  for (const l of leaves.values()) if (l.group !== null && !groups.has(l.group)) return `leaf ${l.id} names a group the design does not hold`;
  return null;
}

/** Why `expect` is not a composed case set's expect over `dag`'s leaves, or null when it is one. */
export function expectIssue(expect, dag) {
  if (!isObject(expect)) return 'the expect is not an object';
  const ids = Object.keys(expect);
  if (ids.length === 0) return 'the expect holds no case';
  const leaves = new Set(dag.leaves.map((l) => l.id));
  for (const id of ids) {
    const e = expect[id];
    if (!CASE_RE.test(id) || !isObject(e) || typeof e.sha256 !== 'string' || !SHA_RE.test(e.sha256)) return `case ${JSON.stringify(id.slice(0, 80))} of the expect is off its shape`;
    if (!(e.leaf === null || (typeof e.leaf === 'string' && leaves.has(e.leaf)))) return `case ${id} names a leaf the design does not hold`;
  }
  return null;
}

/** The export's records ({case id: record text}) read as data, or null when it is no spec-jq/result/v1. */
export function recordsOf(value) {
  if (!isObject(value) || value.schema !== RESULT_SCHEMA || !isObject(value.records)) return null;
  return value.records;
}

/** P: the case ids of `expect` whose exported record text digests (sha256 of its UTF-8) to the expected one. */
export function passSet(records, expect) {
  const out = new Set();
  if (records === null) return out;
  for (const [id, e] of Object.entries(expect)) {
    const text = Object.hasOwn(records, id) ? records[id] : undefined;
    if (typeof text === 'string' && sha256(Buffer.from(text, 'utf8')) === e.sha256) out.add(id);
  }
  return out;
}

/** Each leaf's case ids in `expect` (pool cases, leaf null, are no leaf's). */
export function casesByLeaf(expect) {
  const out = new Map();
  for (const [id, e] of Object.entries(expect)) {
    if (e.leaf === null) continue;
    if (!out.has(e.leaf)) out.set(e.leaf, []);
    out.get(e.leaf).push(id);
  }
  return out;
}

/** The job's base pass set as a Set, or {issue} (FAULT verify_fault) when absent, off its shape or of another version. */
export function basePassingOf(job, casesVersion, expect) {
  const p = job?.base?.passing;
  if (p === undefined || p === null) return { issue: 'the desk holds no pass set for the pinned head (job.base.passing)' };
  if (!isObject(p) || !Number.isSafeInteger(p.cases_version) || !isStrings(p.ids)) return { issue: "the head's pass set is off its shape" };
  if (p.cases_version !== casesVersion) return { issue: `the head's pass set is of case-store version ${p.cases_version}, the check's of ${casesVersion}` };
  const stray = p.ids.find((id) => !Object.hasOwn(expect, id));
  if (stray !== undefined) return { issue: `the head's pass set names ${JSON.stringify(stray.slice(0, 80))}, no case of the expect` };
  return { ids: new Set(p.ids) };
}

/** The job's case-store version, or null when the job names none. */
export function casesVersionOf(job) {
  return posInt(job?.cases?.version) ? job.cases.version : null;
}

/** Whether `path` is a relative path of plain segments, as the desk takes a submitted path. */
export function isRelPath(path) {
  return typeof path === 'string' && path.length > 0 && path.length <= 255 && path.split('/').every((s) => PATH_SEGMENT_RE.test(s) && s !== '.' && s !== '..');
}

/**
 * The submission's paths from job.submission.files, each file under `filesDir` checked against its digest and size:
 * {paths} or {issue} (FAULT verify_fault).
 */
export function submittedOf(job, filesDir) {
  const files = job?.submission?.files;
  if (!Array.isArray(files) || files.length === 0) return { issue: "the job hands no submission's files (verify_reads: files)" };
  const paths = [];
  for (const f of files) {
    if (!isObject(f) || !isRelPath(f.path) || typeof f.sha256 !== 'string' || !SHA_RE.test(f.sha256) || !Number.isSafeInteger(f.bytes)) return { issue: 'a submitted file of the job is off its shape' };
    let bytes;
    try {
      bytes = lstatSync(join(filesDir, f.path)).isFile() ? readFileSync(join(filesDir, f.path)) : null;
    } catch {
      bytes = null;
    }
    if (bytes === null || bytes.length !== f.bytes || sha256(bytes) !== f.sha256) return { issue: `submitted file ${f.path} is not the bytes the job names` };
    paths.push(f.path);
  }
  if (new Set(paths).size !== paths.length) return { issue: 'the job names a submitted path twice' };
  return { paths: paths.sort() };
}

const listed = (ids, max = 6) => (ids.length <= max ? ids.join(', ') : `${ids.slice(0, max).join(', ')} and ${ids.length - max} more`);
const fullyIn = (ids, set) => ids.length > 0 && ids.every((id) => set.has(id));

/** The regression line's detail (B not a subset of P), or null when every case the head passes still passes. */
export function regressionDetail(expect, P, B) {
  const regressed = [...B].filter((id) => !P.has(id)).sort();
  if (regressed.length === 0) return null;
  const where = [...new Set(regressed.map((id) => expect[id].leaf ?? 'pool'))].sort();
  return `${regressed.length} case(s) the head passes fail on this submission (${listed(where)}): a regression`;
}

/** Delta: the leaves whose cases are non-empty, all in P and not all in B, sorted. */
export function deltaOf(cases, P, B) {
  return [...cases.entries()].filter(([, ids]) => fullyIn(ids, P) && !fullyIn(ids, B)).map(([leaf]) => leaf).sort();
}

/**
 * The verdict's lines before the gate (the header's table down to the paths): a REJECTED {outcome, reason_class,
 * detail}, or {outcome: null, delta, weight, dedup_key, measured_class, owns} for a submission the gate decides.
 */
export function judge({ dag, expect, P, B, submitted, minWeight }) {
  const leaves = new Map(dag.leaves.map((l) => [l.id, l]));
  const cases = casesByLeaf(expect);
  const reject = (reason_class, detail, extra = {}) => ({ outcome: 'REJECTED', reason_class, detail, delta: null, weight: null, ...extra });
  const regression = regressionDetail(expect, P, B);
  if (regression !== null) return reject('wrong_output', regression);
  const delta = deltaOf(cases, P, B);
  if (delta.length === 0) {
    const partial = [...cases.entries()].filter(([, ids]) => ids.some((id) => P.has(id) && !B.has(id))).map(([leaf, ids]) => `${leaf} ${ids.filter((id) => P.has(id)).length}/${ids.length}`);
    if (partial.length > 0) return reject('test_failed', `no leaf newly passes whole; partly passing: ${listed(partial.sort())}`);
    return reject('not_reproduced', 'no leaf of the design newly passes: the submission adds nothing the head lacks');
  }
  let unit = null;
  if (delta.length === 1 && leaves.get(delta[0]).group === null) {
    unit = { dedup_key: `leaf:${delta[0]}`, weight: leaves.get(delta[0]).weight };
  } else {
    const group = dag.groups.find((g) => g.leaves.length === delta.length && g.leaves.every((id) => delta.includes(id)));
    if (group !== undefined) unit = { dedup_key: `group:${group.id}`, weight: delta.reduce((s, id) => s + leaves.get(id).weight, 0) };
  }
  if (unit === null) return reject('not_isolated', `the newly passing leaves (${listed(delta)}) are neither one ungrouped leaf nor exactly one claim group`, { delta });
  if (unit.weight < minWeight) return reject('not_reproduced', `${unit.dedup_key} weighs ${unit.weight}, below the value threshold (${minWeight})`, { delta, weight: unit.weight });
  const missing = [];
  for (const id of delta) {
    for (const p of leaves.get(id).parents) {
      if (!delta.includes(p) && !fullyIn(cases.get(p) ?? [], B) && !missing.includes(p)) missing.push(p);
    }
  }
  if (missing.length > 0) return reject('out_of_scope', `${unit.dedup_key} needs parent leaves the head has not landed: ${listed(missing.sort())}`, { delta, weight: unit.weight });
  const owns = [...dag.core_globs, ...delta.flatMap((id) => leaves.get(id).owns)];
  const outside = submitted.filter((p) => !pathMatches(p, owns));
  if (outside.length > 0) return reject('out_of_scope', `submitted path(s) outside ${unit.dedup_key}'s owns and core_globs: ${listed(outside)}`, { delta, weight: unit.weight });
  return { outcome: null, delta, weight: unit.weight, dedup_key: unit.dedup_key, measured_class: `w${unit.weight}`, owns };
}

// ---------------------------------------------------------------- the perf lane (the header's second table)

export const BENCH_SCHEMA = 'spec-jq/bench/v1';
export const JOB_BENCH_SCHEMA = 'makefun/desk-bench/v1';
/** A submitted path matching this claims the benchmark family its file name names. */
export const PERF_CLAIM_GLOB = 'docs/perf/*.md';
/** Runs dropped at each end of an arm's runs before its mean. */
export const BENCH_TRIM = 2;
/** The least net anchor time a claimed family must read, in clock ticks: two ticks apart is the least gap a heat tells. */
export const SPEED_LEAD_TICKS = 20;
export const DEFAULT_MIN_SPEEDUP = '1.10';
export const DEFAULT_GUARD_SLOWDOWN = '1.03';
export const DEFAULT_BENCH_HEATS = '2';
export const DEFAULT_DODGE_RATIO = '1.15';
/**
 * The family-wise level of a check's guard tests at the MAKEFUN_GUARD_SLOWDOWN margin: Bonferroni over them, each at the
 * largest level of the ladder at or under this over their number (stats.mjs bonferroniLevel). At 0.10 an honest claim
 * (every guard family equal, 3% under the margin) is refused under 2% at the box's measured noise, where 0.05 could not
 * catch 80% of 10% slowdowns within DESK_BENCH_MAX_PODS (README.md, the perf lane's power table).
 */
export const GUARD_FAMILY_ALPHA = '0.10';
/** The most guard families one readings names: the ladder's least level covers GUARD_FAMILY_ALPHA over them. */
export const MAX_GUARDS = 31;
/** The detail of the FAULT that asks the desk for a confirm heat (MANIFEST bench.confirm_needed true). */
export const CONFIRM_DETAIL = 'needs a confirm heat';
export const BENCH_ARMS = Object.freeze(['anchor', 'head', 'candidate', 'null']);
/** A guard family's arms: a guard is a non-inferiority check of the candidate against the head, and needs no anchor. */
export const GUARD_ARMS = Object.freeze(['head', 'candidate', 'null']);
const FAMILY_RE = /^B[0-9]{2}-[a-z0-9-]+$/;
const SEED_RE = /^[0-9a-f]{1,128}$/;
const MAX_HEATS = 16;
const MAX_ROUNDS = 1000;

/** Why `bench` is not a design/bench.json over `dag`'s leaves this verifier reads, or null when it is one. */
export function benchIssue(bench, dag) {
  if (!isObject(bench) || bench.schema !== BENCH_SCHEMA) return `the benchmarks are not ${BENCH_SCHEMA}`;
  const r = typeof bench.tier_ratio === 'number' ? rational(String(bench.tier_ratio)) : null;
  if (r === null || r.p <= r.q) return "the benchmarks' tier_ratio is no decimal above 1";
  if (!Array.isArray(bench.families) || bench.families.length === 0) return 'the benchmarks name no family';
  const leaves = new Set(dag.leaves.map((l) => l.id));
  const seen = new Set();
  for (const f of bench.families) {
    if (!isObject(f) || typeof f.id !== 'string' || !FAMILY_RE.test(f.id) || seen.has(f.id)) return 'a benchmark family has no id of its own';
    seen.add(f.id);
    if (!isStrings(f.needs) || f.needs.some((id) => !leaves.has(id))) return `benchmark family ${f.id} needs a leaf the design does not hold`;
  }
  return null;
}

/** Reads the benchmarks: {bench}, {absent: true} when the image holds no design/bench.json, or {issue}. */
export function readBench(base, dag) {
  const path = join(base, 'design', 'bench.json');
  if (!existsSync(path)) return { absent: true };
  try {
    const bench = readJson(path).value;
    const issue = benchIssue(bench, dag);
    return issue === null ? { bench } : { issue };
  } catch (e) {
    return { issue: `the benchmarks (design/bench.json) cannot be read: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** The submitted paths that claim a benchmark family (PERF_CLAIM_GLOB). */
export function perfClaimsOf(paths) {
  return paths.filter((p) => pathMatches(p, [PERF_CLAIM_GLOB]));
}

/** The perf lane's house constants: {knobs: {min_speedup, guard_slowdown, heats, dodge_ratio, min, guard, dodge}} or {issue}. */
export function perfKnobsOf(env) {
  const minText = env.MAKEFUN_MIN_SPEEDUP ?? DEFAULT_MIN_SPEEDUP;
  const guardText = env.MAKEFUN_GUARD_SLOWDOWN ?? DEFAULT_GUARD_SLOWDOWN;
  const heatsText = env.MAKEFUN_BENCH_HEATS ?? DEFAULT_BENCH_HEATS;
  const dodgeText = env.MAKEFUN_DODGE_RATIO ?? DEFAULT_DODGE_RATIO;
  const shown = (v) => JSON.stringify(String(v).slice(0, 20));
  const min = rational(minText);
  if (min === null || min.p < min.q) return { issue: `MAKEFUN_MIN_SPEEDUP is no decimal of at least 1 (${shown(minText)})` };
  const guard = rational(guardText);
  if (guard === null || guard.p < guard.q) return { issue: `MAKEFUN_GUARD_SLOWDOWN is no decimal of at least 1 (${shown(guardText)})` };
  if (typeof heatsText !== 'string' || !/^[1-9]$/.test(heatsText)) return { issue: `MAKEFUN_BENCH_HEATS is no whole number from 1 to 9 (${shown(heatsText)})` };
  const dodge = rational(dodgeText);
  if (dodge === null || dodge.p < dodge.q) return { issue: `MAKEFUN_DODGE_RATIO is no decimal of at least 1 (${shown(dodgeText)})` };
  return { knobs: { min_speedup: minText, guard_slowdown: guardText, heats: Number(heatsText), dodge_ratio: dodgeText, min, guard, dodge } };
}

/**
 * Why `jb` (job.bench) is not the house's readings of a perf claim on `family` over `bench`'s families, or null when
 * it is. Each heat names its own guard families (`guard_families`, sorted, each one of job.bench.guard_families, which
 * is their union over the heats) and `guard_rounds` (from 2·BENCH_TRIM+2 to the heat's rounds; 0 when it guards none).
 * It lists, for the claimed family, each arm's runs in rounds 1..rounds, a round once an arm; for each of its guard
 * families the head's, the candidate's and the null arm's runs in rounds 1..guard_rounds, and no anchor run; and no
 * run of a family it neither claims nor guards. Each run reads its CPU (`cpu_us`) and its wall (`wall_us`), whole µs.
 * It names at most MAX_GUARDS guard families.
 */
export function jobBenchIssue(jb, family, bench) {
  if (jb === undefined || jb === null) return 'the job holds no benchmark readings for a perf claim (job.bench)';
  if (!isObject(jb) || jb.schema !== JOB_BENCH_SCHEMA) return `the job's benchmark readings are not ${JOB_BENCH_SCHEMA}`;
  if (typeof jb.cpu_source !== 'string' || jb.cpu_source.length === 0 || jb.cpu_source.length > 200 || !posInt(jb.tick_us)) return "the job's benchmark readings name no clock (cpu_source, tick_us)";
  if (jb.family !== family) return `the job's benchmark readings are of family ${JSON.stringify(String(jb.family).slice(0, 80))}, the claim's is ${family}`;
  const ids = new Set(bench.families.map((f) => f.id));
  const guards = jb.guard_families;
  if (!isStrings(guards) || new Set(guards).size !== guards.length || guards.some((id) => id === family || !ids.has(id))) return "the job's guard families are not distinct other families of the design";
  if (guards.length > MAX_GUARDS) return `the job names ${guards.length} guard families, more than ${MAX_GUARDS}`;
  if (!Array.isArray(jb.heats) || jb.heats.length === 0 || jb.heats.length > MAX_HEATS) return `the job's benchmark readings hold no heat, or more than ${MAX_HEATS}`;
  const least = 2 * BENCH_TRIM + 2;
  const guarded = new Set();
  for (const [i, heat] of jb.heats.entries()) {
    const at = `heat ${i + 1}`;
    if (!isObject(heat) || typeof heat.seed !== 'string' || !SEED_RE.test(heat.seed) || !(heat.node === null || typeof heat.node === 'string') || !Array.isArray(heat.runs)) return `${at} of the job's benchmark readings is off its shape`;
    if (!Number.isSafeInteger(heat.rounds) || heat.rounds < least || heat.rounds > MAX_ROUNDS) return `${at} times ${heat.rounds} rounds, where a timing at trim ${BENCH_TRIM} takes ${least} to ${MAX_ROUNDS}`;
    const own = heat.guard_families;
    if (!isStrings(own) || own.some((g, k) => k > 0 && own[k - 1] >= g) || own.some((g) => !guards.includes(g))) return `${at}'s guard families are not distinct, sorted families of the job's guard families`;
    const gr = heat.guard_rounds;
    if (own.length === 0 ? gr !== 0 : !Number.isSafeInteger(gr) || gr < least || gr > heat.rounds) {
      return own.length === 0 ? `${at} guards no family, and times its guards over ${gr} rounds, where it takes 0` : `${at} times its guards over ${gr} rounds, where a timing at trim ${BENCH_TRIM} takes ${least} to the heat's ${heat.rounds}`;
    }
    for (const g of own) guarded.add(g);
    const groups = new Map();
    for (const run of heat.runs) {
      const shaped = isObject(run) && BENCH_ARMS.includes(run.arm) && typeof run.family === 'string' && Number.isSafeInteger(run.round) && Number.isSafeInteger(run.cpu_us) && run.cpu_us >= 0
        && Number.isSafeInteger(run.wall_us) && run.wall_us >= 0 && (run.outputs_sha256 === null || (typeof run.outputs_sha256 === 'string' && SHA_RE.test(run.outputs_sha256))) && typeof run.ok === 'boolean';
      if (!shaped) return `a run of ${at} is off its shape`;
      const name = JSON.stringify(run.family.slice(0, 80));
      if (run.family !== family && !own.includes(run.family)) return `${at} lists a run of ${name}, a family it neither claims nor guards`;
      if (run.family !== family && run.arm === 'anchor') return `${at} lists an anchor run of guard family ${run.family}: a guard runs no anchor`;
      const top = run.family === family ? heat.rounds : gr;
      if (run.round < 1 || run.round > top) return `${at} lists the ${run.arm} run of ${run.family} in round ${run.round}, outside its rounds 1 to ${top}`;
      const key = `${run.family} ${run.arm}`;
      if (!groups.has(key)) groups.set(key, new Set());
      if (groups.get(key).has(run.round)) return `${at} lists the ${run.arm} run of ${run.family} in round ${run.round} twice`;
      groups.get(key).add(run.round);
    }
    for (const f of [family, ...own]) {
      const want = f === family ? heat.rounds : gr;
      for (const arm of f === family ? BENCH_ARMS : GUARD_ARMS) {
        const n = groups.get(`${f} ${arm}`)?.size ?? 0;
        if (n !== want) return `${at} lists ${n} ${arm} run(s) of ${f}, where it timed ${want} rounds`;
      }
    }
  }
  const unguarded = guards.filter((g) => !guarded.has(g)).sort();
  if (unguarded.length > 0) return `the job's guard families are not the union of its heats': no heat guards ${listed(unguarded)}`;
  return null;
}

/** The measured class of a perf finding by the tiers it crosses past the head's: 1 w2, 2 w3, 3-4 w5, 5 or more w8. */
export function perfClassOf(crossed) {
  if (!Number.isSafeInteger(crossed) || crossed < 1) return null;
  return crossed >= 5 ? 'w8' : crossed >= 3 ? 'w5' : crossed === 2 ? 'w3' : 'w2';
}

const times = (x) => (x === null ? 'unbounded' : `${x}x`);

/** The median wall over CPU of `runs` (those with CPU on the clock), as {fraction, ratio}, or null with none. */
function wallCpuOf(runs) {
  const timed = runs.filter((x) => x.cpu_us > 0);
  if (timed.length === 0) return null;
  const fraction = wallCpuMedian(timed);
  return { fraction, ratio: fractionOf(fraction) };
}

/** Each heat's statistics (the header's MANIFEST bench heats), over job.bench `jb` already checked by jobBenchIssue. */
function perfHeatsOf({ jb, family, knobs, r }) {
  return jb.heats.map((heat) => {
    const guards = heat.guard_families;
    const families = {};
    for (const f of [family, ...guards]) {
      const of = (arm) => heat.runs.filter((x) => x.family === f && x.arm === arm).map((x) => x.cpu_us);
      const control = medianUs(of('null'));
      const timing = (arm) => (of(arm).length === 0 ? null : timingOf(netOf(of(arm), control), BENCH_TRIM, jb.tick_us));
      families[f] = { null_us: control, anchor: timing('anchor'), head: timing('head'), candidate: timing('candidate') };
    }
    const c = families[family];
    const kHead = tierOfPoint(c.anchor, c.head, r);
    const kCand = tierOfLow(c.anchor, c.candidate, r);
    const wallOf = (arm) => wallCpuOf(heat.runs.filter((x) => x.family === family && x.arm === arm));
    const wh = wallOf('head');
    const wc = wallOf('candidate');
    const dodges = wh !== null && wc !== null && fractionAboveVs(wc.fraction, wh.fraction, knobs.dodge);
    return {
      seed: heat.seed,
      node: heat.node,
      rounds: heat.rounds,
      guard_families: guards,
      guard_rounds: heat.guard_rounds,
      families,
      s_head: { point: ratioPoint(c.head, c.candidate), low: ratioLow(c.head, c.candidate), passes: ratioLowVs(c.head, c.candidate, knobs.min) >= 0 },
      anchor_head: ratioPoint(c.anchor, c.head),
      anchor_candidate: { point: ratioPoint(c.anchor, c.candidate), low: ratioLow(c.anchor, c.candidate) },
      k_head: kHead,
      k_cand: kCand,
      tiers_crossed: kCand === null ? null : kCand - Math.max(0, kHead ?? 0),
      wall_cpu: { head: wh?.ratio ?? null, candidate: wc?.ratio ?? null, passes: !dodges },
    };
  });
}

/**
 * The guards (the header's paired guard), over job.bench `jb` already checked by jobBenchIssue: per family of
 * jb.guard_families, its rounds pooled over every heat guarding it, each round's head and candidate runs net of that
 * heat's control, Yuen's paired test of candidate - MAKEFUN_GUARD_SLOWDOWN × head at the Bonferroni level of
 * GUARD_FAMILY_ALPHA over the number of guard families.
 */
function perfGuardsOf({ jb, knobs }) {
  const families = [...jb.guard_families].sort();
  const level = bonferroniLevel(rational(GUARD_FAMILY_ALPHA), families.length);
  return families.map((g) => {
    const pairs = [];
    const heats = [];
    jb.heats.forEach((heat, i) => {
      if (!heat.guard_families.includes(g)) return;
      heats.push(i + 1);
      const runs = heat.runs.filter((x) => x.family === g);
      const control = medianUs(runs.filter((x) => x.arm === 'null').map((x) => x.cpu_us));
      const at = (arm, round) => runs.find((x) => x.arm === arm && x.round === round).cpu_us - control;
      for (let round = 1; round <= heat.guard_rounds; round++) pairs.push({ head: at('head', round), candidate: at('candidate', round) });
    });
    const { slower, ...test } = pairedSlowerOf(pairs, knobs.guard, BENCH_TRIM, level, jb.tick_us);
    return { family: g, heats, level, ...test, ok: !slower };
  });
}

/**
 * The perf table from its run checks on (the header's second table, after the gate): {bench, verdict}, `bench` the
 * MANIFEST's block and `verdict` {outcome, reason_class, detail, dedup_key?, measured_class?}. `bench` the design's
 * benchmarks, `family` the claimed family's entry, `jb` job.bench checked by jobBenchIssue, `B` the head's pass set.
 */
export function judgePerf({ bench, family, jb, expect, B, knobs }) {
  const id = family.id;
  const r = rational(String(bench.tier_ratio));
  const heats = perfHeatsOf({ jb, family: id, knobs, r });
  const guards = perfGuardsOf({ jb, knobs });
  const kCand = heats.some((h) => h.k_cand === null) ? null : Math.min(...heats.map((h) => h.k_cand));
  // The head's tier counts from t0: an anchor-speed head reads t-1 on half its heats, which no claim may cross.
  const kHead = Math.max(0, ...heats.map((h) => h.k_head ?? 0));
  const crossed = kCand === null ? null : kCand - kHead;
  const block = {
    family: id,
    guard_families: jb.guard_families,
    cpu_source: jb.cpu_source,
    tick_us: jb.tick_us,
    trim: BENCH_TRIM,
    tier_ratio: bench.tier_ratio,
    min_speedup: knobs.min_speedup,
    guard_slowdown: knobs.guard_slowdown,
    guard_alpha: GUARD_FAMILY_ALPHA,
    dodge_ratio: knobs.dodge_ratio,
    heats_required: knobs.heats,
    heats,
    guards,
    k_head: kHead,
    k_cand: kCand,
    tiers_crossed: crossed,
    confirm_needed: false,
  };
  const out = (outcome, reason_class, detail, extra = {}) => ({ bench: block, verdict: { outcome, reason_class, detail, ...extra } });
  const fault = (detail) => out('FAULT', 'verify_fault', detail);

  // The run checks: the house's own arms first (no verdict stands on them), then the candidate's.
  const wrong = [];
  for (const [i, heat] of jb.heats.entries()) {
    for (const f of [id, ...heat.guard_families]) {
      const where = `${f} in heat ${i + 1}`;
      const of = (arm) => heat.runs.filter((x) => x.family === f && x.arm === arm);
      if (of('null').some((x) => !x.ok)) return fault(`a null run of ${where} did not end ok: the heat is no measurement`);
      const head = of('head');
      if (head.some((x) => !x.ok || x.outputs_sha256 === null) || new Set(head.map((x) => x.outputs_sha256)).size !== 1) return fault(`the head's runs of ${where} did not all end ok on one outputs digest: the heat is no measurement`);
      const ref = head[0].outputs_sha256;
      if (of('anchor').some((x) => !x.ok || x.outputs_sha256 !== ref)) return fault(`an anchor run of ${where} did not end ok on the head's outputs: the house owes an anchor that runs the family`);
      if (['anchor', 'head', 'candidate'].some((arm) => of(arm).some((x) => x.cpu_us === 0))) return fault(`a timed run of ${where} read 0 µs: the clock is not reading`);
      if (['anchor', 'head', 'candidate'].some((arm) => of(arm).some((x) => x.wall_us === 0))) return fault(`a timed run of ${where} read 0 µs of wall: the wall clock is not reading`);
      const bad = of('candidate').filter((x) => !x.ok || x.outputs_sha256 !== ref);
      if (bad.length > 0) wrong.push(`${where} (${bad.length} of ${f === id ? heat.rounds : heat.guard_rounds} run(s))`);
    }
  }
  if (wrong.length > 0) return out('REJECTED', 'wrong_output', `the candidate's benchmark runs did not all end ok on the head's outputs: ${listed(wrong)}`);

  const floor = SPEED_LEAD_TICKS * jb.tick_us;
  const thin = heats.findIndex((h) => h.families[id].anchor.trimmed_mean_us < floor);
  if (thin >= 0) return fault(`${id}'s net anchor time in heat ${thin + 1} is ${heats[thin].families[id].anchor.trimmed_mean_us} µs, under ${SPEED_LEAD_TICKS} ticks of ${jb.tick_us} µs: the house owes a bigger family`);

  const cases = casesByLeaf(expect);
  const missing = family.needs.filter((leaf) => !fullyIn(cases.get(leaf) ?? [], B)).sort();
  if (missing.length > 0) return out('REJECTED', 'out_of_scope', `benchmark family ${id} needs leaves the head has not landed: ${listed(missing)}`);

  const dodged = heats.findIndex((h) => !h.wall_cpu.passes);
  if (dodged >= 0) {
    const w = heats[dodged].wall_cpu;
    return out('REJECTED', 'policy_violation', `${id}: the candidate's median wall over CPU is ${w.candidate} in heat ${dodged + 1}, the head's ${w.head}, past MAKEFUN_DODGE_RATIO (${knobs.dodge_ratio}x): time slept off the CPU clock is no speed-up`);
  }

  const slow = heats.findIndex((h) => !h.s_head.passes);
  if (slow >= 0) {
    const s = heats[slow].s_head;
    return out('REJECTED', 'not_reproduced', `${id}: the head's time over the candidate's is ${times(s.point)} in heat ${slow + 1}, its lower bound ${times(s.low)}, below the improvement threshold (${knobs.min_speedup}x)`);
  }

  if (crossed === null || crossed < 1 || kCand < 1) {
    const tiers = heats.map((h, i) => `heat ${i + 1} head t${h.k_head ?? '-'}, candidate t${h.k_cand ?? '-'}`).join('; ');
    return out('REJECTED', 'not_reproduced', `${id}: the candidate crosses no new tier past the head's over the anchor, the head's counted from t0 (${tiers}; tier ratio ${bench.tier_ratio})`);
  }

  const dedup_key = `perf:${id}:t${kCand}`;
  const measured_class = perfClassOf(crossed);
  if (heats.length < knobs.heats) {
    block.confirm_needed = true;
    return fault(CONFIRM_DETAIL);
  }

  const slower = guards.filter((g) => !g.ok).map((g) => `${g.family} (${times(g.slowdown)} over ${g.pairs} paired rounds of heat ${g.heats.join(', ')}; candidate - ${knobs.guard_slowdown} × head ${g.mean_us} ± ${g.half_us} µs a round)`);
  if (slower.length > 0) {
    return out('REJECTED', 'test_failed', `the candidate is slower than the head past ${knobs.guard_slowdown}x on guard family ${listed(slower)}, at a family-wise ${GUARD_FAMILY_ALPHA} over ${guards.length} guard test(s) (one-sided ${guards[0].level} each)`);
  }

  const low = Math.min(...heats.map((h) => h.s_head.low ?? Infinity));
  return out('ACCEPTED', null, `${dedup_key}: the candidate runs ${id} at least ${low === Infinity ? 'unboundedly' : `${low}x`} the head's speed (threshold ${knobs.min_speedup}x), ${crossed} tier(s) past the head's (${measured_class}), every guard family within ${knobs.guard_slowdown}x, its wall over CPU the head's, every case kept, the gate clean, over ${heats.length} heat(s)`, { dedup_key, measured_class });
}

/** Runs the static gate over the submission: {g} or {issue} when it could not run (FAULT verify_fault). */
async function gateOf({ input, base, output, gate, submitted, dag, audit }) {
  const headDir = existsSync(join(input, 'head')) ? join(input, 'head') : base;
  audit.head = headDir === base ? 'image' : 'staged';
  const runGate = gate ?? (await import('./gate/gate.mjs')).runGate;
  try {
    return { g: await runGate({ headDir, filesDir: join(input, 'files'), submitted, dag, scratch: scratchDir(output, 'gate') }) };
  } catch (e) {
    process.stderr.write(`verify: the gate: ${e instanceof Error ? e.stack : String(e)}\n`);
    return { issue: `the static gate could not run: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** A perf claim's verdict (the header's second table), from runVerify's checked inputs. */
async function runPerf({ manifest, done, job, dag, expect, P, B, submitted, claims, input, base, output, env, gate }) {
  const audit = manifest.audit;
  manifest.bench = null;
  audit.perf_claims = claims;
  const rb = readBench(base, dag);
  if (rb.absent) return done('REJECTED', 'out_of_scope', `${claims[0]} claims a benchmark family, and the design holds none (design/bench.json)`);
  if (rb.issue) return done('FAULT', 'verify_fault', rb.issue);
  const k = perfKnobsOf(env);
  if (k.issue) return done('FAULT', 'verify_fault', k.issue);
  const regression = regressionDetail(expect, P, B);
  if (regression !== null) return done('REJECTED', 'wrong_output', regression);
  if (claims.length > 1) return done('REJECTED', 'not_isolated', `a perf claim names one benchmark family, and this submission names ${claims.length}: ${listed(claims)}`);
  const delta = deltaOf(casesByLeaf(expect), P, B);
  manifest.delta = delta;
  if (delta.length > 0) return done('REJECTED', 'not_isolated', `a perf claim newly completes no leaf, and this one newly completes ${listed(delta)}: a leaf is a pull request of its own`);
  const id = basename(claims[0], '.md');
  const family = rb.bench.families.find((f) => f.id === id);
  if (family === undefined) return done('REJECTED', 'out_of_scope', `${claims[0]} names no benchmark family of the design (design/bench.json)`);
  // The gate before the readings: the desk's pre-judge (no job.bench) refuses a gate violation before any heat.
  const gr = await gateOf({ input, base, output, gate, submitted, dag, audit });
  if (gr.issue) return done('FAULT', 'verify_fault', gr.issue);
  manifest.gate = gr.g;
  if (!gr.g.ok) return done('REJECTED', 'policy_violation', `the static gate refuses the perf claim on ${id}: ${listed(gr.g.failures, 5)}`);
  const ji = jobBenchIssue(job?.bench, id, rb.bench);
  if (ji !== null) return done('FAULT', 'verify_fault', ji);
  const j = judgePerf({ bench: rb.bench, family, jb: job.bench, expect, B, knobs: k.knobs });
  manifest.bench = j.bench;
  const { outcome, reason_class, detail, ...extra } = j.verdict;
  return done(outcome, reason_class, detail, extra);
}

/** The scratch under $MAKEFUN_OUTPUT_DIR (the desk's /output), or a temp dir on a local run. */
export function scratchDir(output, name) {
  if (output === undefined) return mkdtempSync(join(tmpdir(), `spec-jq-${name}-`));
  const dir = join(output, name);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Reads the design: {dag} or {issue}. */
export function readDag(base) {
  try {
    const dag = readJson(join(base, 'design', 'dag.json')).value;
    const issue = dagIssue(dag);
    return issue === null ? { dag } : { issue };
  } catch (e) {
    return { issue: `the design (design/dag.json) cannot be read: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/**
 * The verdict of one check (the header), as data: {manifest, verdict}. `input`, `base`, `output` the three directories,
 * `env` the house constants, `gate` the static gate (gate/gate.mjs runGate, loaded when first needed).
 */
export async function runVerify({ input, base = BASE, output, env = process.env, gate }) {
  const manifest = { schema: MANIFEST_SCHEMA, passing: null, cases_version: null, delta: null, weight: null, gate: null, audit: {} };
  const audit = manifest.audit;
  const done = (outcome, reason_class, detail, extra = {}) => ({ manifest, verdict: { outcome, reason_class, detail, ...extra } });
  let job;
  try {
    job = readJson(join(input, 'job.json')).value;
  } catch (e) {
    return done('FAULT', 'verify_fault', `the job cannot be read: ${e instanceof Error ? e.message : String(e)}`);
  }
  const d = readDag(base);
  if (d.issue) return done('FAULT', 'verify_fault', d.issue);
  const dag = d.dag;
  let expect;
  try {
    const read = readJson(join(input, 'expect.json'));
    expect = read.value;
    audit.expect_sha256 = read.sha256;
  } catch (e) {
    return done('FAULT', 'expect_invalid', `the expect cannot be read: ${e instanceof Error ? e.message : String(e)}`);
  }
  const ei = expectIssue(expect, dag);
  if (ei !== null) return done('FAULT', 'expect_invalid', ei);
  audit.cases = Object.keys(expect).length;
  const minText = env.MAKEFUN_MIN_WEIGHT ?? DEFAULT_MIN_WEIGHT;
  if (!/^[1-9][0-9]{0,5}$/.test(minText)) return done('FAULT', 'verify_fault', `MAKEFUN_MIN_WEIGHT is no positive integer (${JSON.stringify(String(minText).slice(0, 20))})`);
  const minWeight = Number(minText);
  audit.min_weight = minWeight;

  // The export is the submission's product: only its record texts are read, and what cannot be read passes nothing.
  let records = null;
  try {
    const read = readJson(join(input, 'export', String(job?.result_path ?? 'result.json')));
    audit.result_sha256 = read.sha256;
    records = recordsOf(read.value);
    if (records !== null) {
      audit.result_records = Object.keys(records).length;
      audit.cases_seen_claimed = Number.isSafeInteger(read.value.cases_seen) ? read.value.cases_seen : null;
    }
  } catch (e) {
    process.stderr.write(`verify: the export: ${e instanceof Error ? e.message : String(e)}\n`);
  }
  if (records === null) audit.result_unreadable = true;
  const P = passSet(records, expect);
  manifest.passing = [...P].sort();
  audit.passing = P.size;

  const version = casesVersionOf(job);
  if (version === null) return done('FAULT', 'verify_fault', 'the job names no case-store version (job.cases.version: the campaign reads `cases: store`)');
  manifest.cases_version = version;
  const b = basePassingOf(job, version, expect);
  if (b.issue) return done('FAULT', 'verify_fault', b.issue);
  audit.base_passing = b.ids.size;
  const s = submittedOf(job, join(input, 'files'));
  if (s.issue) return done('FAULT', 'verify_fault', s.issue);
  audit.submitted_files = s.paths.length;

  const claims = perfClaimsOf(s.paths);
  if (claims.length > 0) return runPerf({ manifest, done, job, dag, expect, P, B: b.ids, submitted: s.paths, claims, input, base, output, env, gate });

  const j = judge({ dag, expect, P, B: b.ids, submitted: s.paths, minWeight });
  manifest.delta = j.delta;
  manifest.weight = j.weight;
  if (j.outcome !== null) return done(j.outcome, j.reason_class, j.detail);

  const gr = await gateOf({ input, base, output, gate, submitted: s.paths, dag, audit });
  if (gr.issue) return done('FAULT', 'verify_fault', gr.issue);
  const g = gr.g;
  manifest.gate = g;
  if (!g.ok) return done('REJECTED', 'policy_violation', `the static gate refuses ${j.dedup_key}: ${listed(g.failures, 5)}`);
  return done('ACCEPTED', null, `${j.dedup_key} newly passes whole (${j.measured_class}), its parents landed, the gate clean`, { dedup_key: j.dedup_key, measured_class: j.measured_class });
}

/**
 * Runs `body` with the process's stdout sent to stderr (a tool's stray line would break the strict machine lines),
 * then prints MANIFEST and VERDICT on the real stdout and sets the exit code.
 */
export async function asVerifier(name, body) {
  const write = process.stdout.write.bind(process.stdout);
  process.stdout.write = (chunk, ...rest) => process.stderr.write(chunk, ...rest);
  let out;
  try {
    out = await body();
  } catch (e) {
    // A verifier that exits without its lines is the desk's FAULT checker_fault: free, and visible to the house.
    process.stderr.write(`${name}: ${e instanceof Error ? e.stack : String(e)}\n`);
    process.exitCode = 3;
    return;
  }
  write(`MANIFEST ${JSON.stringify(out.manifest)}\nVERDICT ${JSON.stringify(out.verdict)}\n`);
  process.exitCode = EXIT[out.verdict.outcome];
}

/** The check's scratch: $MAKEFUN_OUTPUT_DIR, else /output when there is one, else none (a temp dir per use). */
export function outputDir() {
  return process.env.MAKEFUN_OUTPUT_DIR ?? (existsSync('/output') ? '/output' : undefined);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await asVerifier('verify', () => runVerify({ input: process.env.MAKEFUN_INPUT_DIR ?? '/input', output: outputDir() }));
}
