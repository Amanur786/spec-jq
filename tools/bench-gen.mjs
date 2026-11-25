// The benchmark instance generator (design/BENCHMARKS.md, design/bench.json). Every perf check draws its instances
// here, from the family it measures and a seed the check picks and reveals afterwards, so anyone can draw the same
// instances again:
//
//   node tools/bench-gen.mjs --family <id> --seed <seed> [--instances <n>]
//
// writes one instance a line, as JSON, to stdout (`--instances` defaults to the family's count in design/bench.json).
//
// An instance is either
//
//   {filter, input}       one jq program and one JSON input: what a hidden case is, and run the same way
//   {filters, input}      a cold-start instance: a few programs over one input, run in a fresh worker that loads the
//                         tree's src/index.js first (tools/bench.mjs)
//
// It is pure: instance(family, seed, index) depends on nothing but its three arguments (no clock, no ambient
// randomness, no file), so the same arguments give the same instance on any machine, and instance i of a run does not
// depend on how many instances the run draws. Each instance's randomness is sfc32 over the first 16 bytes of
// sha256("spec-jq/bench/v1\n<family>\n<seed>\n<index>"). No dependencies but node's own crypto.
//
// What it draws stays inside the hidden cases' own rules (DESIGN.md "Out of scope"): no environment, clock, input or
// module builtin; numbers are whole numbers well inside 2^53 or short binary fractions (k/8 in an input, a few binary
// places more once a program divides by 2, 4 or 8), so no number's jq text differs from the double's; every string is
// well formed; nesting stays a few levels deep; every program gives exactly one output (an array or a summary) on a
// correct tree and raises no error; and each family's programs use only the constructs of the leaves its `needs` names
// (design/bench.json), so a family is runnable once they have landed. Field names carry a digit (`kx3`), so none is a
// keyword or a builtin.
//
// Every family's programs are drawn from a grammar over its constructs, not from a list of templates: their shape, not
// only their constants and names, changes from instance to instance and from seed to seed.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const GENERATOR = 'spec-jq/bench-gen/v1';

/** The design file that lists the families, beside this tool. */
export const DESIGN_URL = new URL('../design/bench.json', import.meta.url);

// ---------------------------------------------------------------------------------------------------------------------
// The randomness.

/** A seeded generator over `text`: `next()` in [0, 1) and the helpers the draws use. */
export function rngOf(text) {
  const h = createHash('sha256').update(text, 'utf8').digest();
  let a = h.readUInt32BE(0);
  let b = h.readUInt32BE(4);
  let c = h.readUInt32BE(8);
  let d = h.readUInt32BE(12);
  const u32 = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 16; i += 1) u32();
  const r = {
    /** A double in [0, 1) with 53 random bits. */
    next: () => (u32() * 2 ** 21 + (u32() >>> 11)) / 2 ** 53,
    /** A whole number from lo to hi, both included. */
    int: (lo, hi) => lo + Math.floor(r.next() * (hi - lo + 1)),
    chance: (p) => r.next() < p,
    pick: (items) => items[Math.floor(r.next() * items.length)],
    /** lo..hi results of fn(i). */
    list: (lo, hi, fn) => Array.from({ length: r.int(lo, hi) }, (_, i) => fn(i)),
    /** A string of lo..hi picks from `pieces` (a string, split by code point, or an array). */
    str: (pieces, lo, hi) => {
      const from = typeof pieces === 'string' ? [...pieces] : pieces;
      let out = '';
      for (let n = r.int(lo, hi); n > 0; n -= 1) out += r.pick(from);
      return out;
    },
    /** `n` distinct items drawn by fn(). */
    distinct: (n, fn) => {
      const seen = new Set();
      while (seen.size < n) seen.add(fn());
      return [...seen];
    },
    /** `items` in a random order (a copy). */
    shuffle: (items) => {
      const out = [...items];
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = r.int(0, i);
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
  return r;
}

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';
/** Code points outside ASCII, none next to a surrogate or past U+10FFFE: two-byte, three-byte and four-byte UTF-8. */
const WIDE = ['é', 'ü', 'ß', 'ж', '日', '本', '€', '😀', '🎉'];

/** jq string literal text for `s` (JSON's escapes are jq's). */
const q = (s) => JSON.stringify(s);

/** A field name: letters, then a digit, so never a keyword or a builtin. */
const fieldName = (r) => `${r.str(LOWER, 1, 4)}${r.int(0, 9)}`;

/** `n` distinct field names. */
const fieldNames = (r, n) => r.distinct(n, () => fieldName(r));

/** A word of lower-case letters, now and then capitalised or carrying a wide code point. */
function word(r) {
  let w = r.str(LOWER, 2, 8);
  if (r.chance(0.2)) w = r.pick(UPPER) + w;
  if (r.chance(0.1)) w += r.pick(WIDE);
  return w;
}

// ---------------------------------------------------------------------------------------------------------------------
// B01-compile: one large program over a small input. The program's text dominates; what it computes is cheap.

const COMPILE_TEXT = 8_000;

function compileInput(r) {
  return { a: r.int(1, 99), b: r.int(1, 99), c: r.int(1, 99), s: r.str(LOWER, 3, 12), xs: r.list(3, 8, () => r.int(0, 50)) };
}

/**
 * A program generator over a typed grammar: `.` is the input object wherever a term is drawn. `$in` is bound after
 * the defs, so a def's body never names it.
 */
class ProgramDraw {
  constructor(r) {
    this.r = r;
    this.n = 0;
    this.defs = [];
    this.inBound = false;
  }

  fresh(prefix) {
    this.n += 1;
    return `${prefix}${this.n}`;
  }

  lit() {
    return String(this.r.int(0, 999));
  }

  num(depth, vars) {
    const r = this.r;
    if (depth <= 0 || r.chance(0.25)) {
      const leaves = ['.a', '.b', '.c', this.lit(), '(.xs | length)', '(.s | length)', `.xs[${r.int(0, 2)}]`];
      if (this.inBound) leaves.push('$in.a', '$in.b');
      if (vars.length > 0) leaves.push(r.pick(vars), r.pick(vars));
      return r.pick(leaves);
    }
    const d = depth - 1;
    const forms = [
      () => `(${this.num(d, vars)} + ${this.num(d, vars)})`,
      () => `(${this.num(d, vars)} - ${this.num(d, vars)})`,
      () => `(${this.num(d, vars)} * ${r.int(1, 9)})`,
      () => `(${this.num(d, vars)} % ${r.int(2, 97)})`,
      () => `(-${this.num(d, vars)})`,
      () => `(if ${this.bool(d, vars)} then ${this.num(d, vars)} else ${this.num(d, vars)} end)`,
      () => `(if ${this.bool(d, vars)} then ${this.num(d, vars)} elif ${this.bool(d, vars)} then ${this.num(d, vars)} else ${this.num(d, vars)} end)`,
      () => `([${this.num(d, vars)}, ${this.str(d, vars)}, ${this.bool(d, vars)}] | length)`,
      () => {
        const v = this.fresh('$v');
        return `(reduce .xs[] as ${v} (${this.num(d, vars)}; . + ${v}))`;
      },
      () => {
        const v = this.fresh('$w');
        return `(${this.num(d, vars)} as ${v} | ${v} + ${this.num(d, [...vars, v])})`;
      },
      () => `(try ${this.num(d, vars)} catch 0)`,
      () => `([.xs[] | select(. > ${r.int(0, 50)})] | length)`,
      () => `(.xs | map(. * ${r.int(1, 9)}) | .[${r.int(0, 2)}])`,
    ];
    if (this.defs.length > 0) forms.push(() => this.call(d, vars), () => this.call(d, vars));
    return r.pick(forms)();
  }

  call(depth, vars) {
    const def = this.r.pick(this.defs);
    return def.arity === 0 ? def.name : `${def.name}(${this.num(depth, vars)})`;
  }

  bool(depth, vars) {
    const r = this.r;
    if (depth <= 0 || r.chance(0.3)) {
      return r.pick([
        `(.a > ${this.lit()})`,
        'true',
        'false',
        `(.s == ${q(r.str(LOWER, 1, 4))})`,
        `has(${q(r.pick(['a', 'b', 's', 'zz', 'q1']))})`,
        `(.xs | has(${r.int(0, 9)}))`,
      ]);
    }
    const d = depth - 1;
    return r.pick([
      () => `(${this.bool(d, vars)} and ${this.bool(d, vars)})`,
      () => `(${this.bool(d, vars)} or ${this.bool(d, vars)})`,
      () => `(${this.bool(d, vars)} | not)`,
      () => `(${this.num(d, vars)} == ${this.num(d, vars)})`,
      () => `(${this.num(d, vars)} <= ${this.num(d, vars)})`,
      () => `(${this.num(d, vars)} != ${this.num(d, vars)})`,
      () => `(${this.str(d, vars)} < ${this.str(d, vars)})`,
    ])();
  }

  str(depth, vars) {
    const r = this.r;
    if (depth <= 0 || r.chance(0.3)) return r.pick([q(word(r)), '.s', this.inBound ? '$in.s' : '.s', q(r.str(LOWER + DIGITS + ' ', 0, 10))]);
    const d = depth - 1;
    return r.pick([
      () => `(${this.str(d, vars)} + ${this.str(d, vars)})`,
      () => `"${r.str(LOWER, 0, 5)}\\(${this.num(d, vars)})${r.str(LOWER, 0, 5)}"`,
      () => `(if ${this.bool(d, vars)} then ${this.str(d, vars)} else ${this.str(d, vars)} end)`,
      () => `(.s[${r.int(0, 2)}:${r.int(2, 6)}])`,
      () => `(${this.str(d, vars)} * ${r.int(1, 3)})`,
    ])();
  }

  value(depth) {
    const r = this.r;
    const d = depth;
    return r.pick([
      () => this.num(d, []),
      () => this.num(d, []),
      () => this.str(d, []),
      () => this.bool(d, []),
      () => `[${this.num(d - 1, [])}, ${this.str(d - 1, [])}, ${this.bool(d - 1, [])}]`,
      () => `[.xs[] | . + ${r.int(0, 9)}]`,
      () => `{${fieldName(r)}: ${this.num(d - 1, [])}, (${this.str(d - 1, [])}): ${this.bool(d - 1, [])}}`,
      () => '{a, s}',
    ])();
  }

  /** lo..hi defs, each one of three forms. */
  defsText(lo = 5, hi = 9) {
    const r = this.r;
    const out = [];
    for (let i = r.int(lo, hi); i > 0; i -= 1) {
      const name = `${this.fresh('f')}${r.str(LOWER, 1, 3)}`;
      const form = r.int(0, 2);
      if (form === 0) out.push({ name, arity: 1, text: `def ${name}(g): g + ${this.num(1, [])};` });
      else if (form === 1) out.push({ name, arity: 1, text: `def ${name}($x): $x * ${r.int(1, 9)} + ${this.num(1, ['$x'])};` });
      else out.push({ name, arity: 0, text: `def ${name}: ${this.num(2, [])};` });
      // A later def may call an earlier one, as the scope rule allows.
      this.defs.push(out[out.length - 1]);
    }
    return out.map((d) => d.text).join(' ');
  }

  program() {
    const defs = this.defsText();
    this.inBound = true;
    const keys = [];
    let size = defs.length;
    while (size < COMPILE_TEXT) {
      const entry = `${this.fresh('k')}${this.r.str(LOWER, 0, 3)}: ${this.value(this.r.int(2, 4))}`;
      keys.push(entry);
      size += entry.length + 2;
    }
    return `${defs} . as $in | {${keys.join(', ')}}`;
  }

  /**
   * A small program of the same grammar (the cold start's): maybe a def or two, maybe `$in`, then two or three values
   * in an array or an object.
   */
  small() {
    const r = this.r;
    const defs = r.chance(0.5) ? `${this.defsText(1, 2)} ` : '';
    this.inBound = r.chance(0.5);
    const values = Array.from({ length: r.int(2, 3) }, () => this.value(r.int(1, 3)));
    const body = r.chance(0.5) ? `[${values.join(', ')}]` : `{${values.map((v) => `${this.fresh('k')}${r.str(LOWER, 0, 2)}: ${v}`).join(', ')}}`;
    return `${defs}${this.inBound ? '. as $in | ' : ''}${body}`;
  }
}

function drawCompile(r) {
  return { filter: new ProgramDraw(r).program(), input: compileInput(r) };
}

// ---------------------------------------------------------------------------------------------------------------------
// The families after B01 draw their programs from grammars too, each over its own constructs: a part of a program is a
// skeleton picked from a few forms whose holes are filled by recursive draws (number terms, conditions, stages,
// streams, regular expressions), so a program text almost never recurs from one draw to the next, and a table of the
// texts drawn so far covers next to none of a fresh draw.

/** The bound on a number term's magnitude: well inside 2^53, so a sum of a few thousand of them stays exact. */
const TERM_LIMIT = 2 ** 36;

/** A number term's text and what is known of every value it can take. */
const term = (t, max, more = {}) => ({ t, max, int: true, neg: false, frac: 0, ...more });

/**
 * A number term over a family's own leaves. `g.leaf()` draws a leaf term; `g.add` allows `+` and `-`, `g.mul` allows
 * `*`, `%` and (unless `g.div` is false) division by a power of two, `g.cond(depth)` (when given) allows `if`, and
 * `g.forms(depth)` adds the family's own forms. Every value stays within TERM_LIMIT, is whole wherever `int` says so (`%` is taken of whole,
 * non-negative values only) and has at most `frac` binary places, so its jq text is the double's. No form can give -0.
 */
function numTerm(r, g, depth) {
  if (depth <= 0 || r.chance(0.25)) return g.leaf();
  const d = depth - 1;
  const sub = () => numTerm(r, g, d);
  const joined = (a, b, t, neg) =>
    a.max + b.max > TERM_LIMIT ? a : term(t, a.max + b.max, { int: a.int && b.int, neg, frac: Math.max(a.frac, b.frac) });
  const forms = [];
  if (g.add) {
    forms.push(() => {
      const [a, b] = [sub(), sub()];
      return joined(a, b, `(${a.t} + ${b.t})`, a.neg || b.neg);
    });
    forms.push(() => {
      const [a, b] = [sub(), sub()];
      return joined(a, b, `(${a.t} - ${b.t})`, true);
    });
    forms.push(() => {
      const a = sub();
      const c = r.int(1, 999);
      return a.max + c > TERM_LIMIT ? a : { ...a, t: `(${a.t} + ${c})`, max: a.max + c };
    });
  }
  if (g.mul) {
    forms.push(() => {
      const a = sub();
      const c = r.int(2, 9);
      return a.max * c > TERM_LIMIT ? a : { ...a, t: `(${a.t} * ${c})`, max: a.max * c };
    });
    forms.push(() => {
      const a = sub();
      if (!a.int || a.neg) return a;
      const m = r.int(2, 97);
      return term(`(${a.t} % ${m})`, m - 1);
    });
    forms.push(() => {
      const a = sub();
      if (g.div === false || a.frac > 6) return a;
      const p = r.int(1, 3);
      return { ...a, t: `(${a.t} / ${2 ** p})`, max: a.max / 2 ** p, int: false, frac: a.frac + p };
    });
  }
  if (g.cond) {
    forms.push(() => {
      const c = g.cond(d);
      const [a, b] = [sub(), sub()];
      return term(`(if ${c} then ${a.t} else ${b.t} end)`, Math.max(a.max, b.max), {
        int: a.int && b.int,
        neg: a.neg || b.neg,
        frac: Math.max(a.frac, b.frac),
      });
    });
  }
  if (g.forms) forms.push(...g.forms(d));
  return forms.length > 0 ? r.pick(forms)() : g.leaf();
}

const COMPARE = ['<', '<=', '>', '>=', '==', '!='];

/**
 * A condition over number terms: a comparison with a constant inside the term's range, of two terms, a remainder
 * test, and (with `g.logic`) `and` and `or`; any of them turned round by `not`. `g.conds` adds the family's own.
 */
function condTerm(r, g, depth) {
  const d = Math.max(0, depth - 1);
  const forms = [
    () => {
      const a = numTerm(r, g, d);
      return `(${a.t} ${r.pick(COMPARE)} ${r.int(0, Math.max(1, Math.floor(a.max)))})`;
    },
    () => `(${numTerm(r, g, d).t} ${r.pick(COMPARE)} ${numTerm(r, g, d).t})`,
  ];
  if (g.mul) {
    forms.push(() => {
      const a = numTerm(r, g, d);
      if (!a.int || a.neg) return `(${a.t} > ${r.int(0, Math.max(1, Math.floor(a.max)))})`;
      const m = r.int(2, 9);
      return `(${a.t} % ${m} ${r.pick(['==', '!='])} ${r.int(0, m - 1)})`;
    });
  }
  if (depth > 0) {
    forms.push(() => `(${condTerm(r, g, d)} | not)`);
    if (g.logic) forms.push(() => `(${condTerm(r, g, d)} ${r.pick(['and', 'or'])} ${condTerm(r, g, d)})`);
  }
  if (g.conds) forms.push(...g.conds(d));
  return r.pick(forms)();
}

/** A slice's bounds within 0..n: [a, b] with a < b. */
function sliceOf(r, n, lo = 1, hi = n) {
  const len = r.int(Math.min(lo, n), Math.min(hi, n));
  const a = r.int(0, n - len);
  return [a, a + len];
}

/** `n` parts, each a fresh draw of part(), joined as `[(p1), (p2), ...]`: one output, an array. */
function composed(r, part, n) {
  const parts = [];
  for (let i = 0; i < n; i += 1) parts.push(`(${part()})`);
  return `[${parts.join(', ')}]`;
}

// ---------------------------------------------------------------------------------------------------------------------
// B02-cold-start: a few small programs over one small input, each instance in a fresh worker. Each program is drawn
// from B01's grammar at a small size.

function drawColdStart(r) {
  const filters = Array.from({ length: 4 }, () => new ProgramDraw(r).small());
  return { filters, input: compileInput(r) };
}

// ---------------------------------------------------------------------------------------------------------------------
// B03-iterate: iteration, select and map over a big array of records. Constructs: `.[]`, field access, slices,
// construction, `* / %`, comparisons, `and`/`or`/`not`, length, map, select and the type selectors (no `+`, no
// variables).

const ITERATE_ROWS = 1_000;

function drawIterate(r) {
  const [id, k, v, tags, name] = fieldNames(r, 5);
  const input = Array.from({ length: ITERATE_ROWS }, (_, i) => ({
    [id]: i,
    [k]: r.int(0, 999),
    [v]: r.int(0, 9_999),
    [tags]: r.list(0, 4, () => r.int(0, 99)),
    [name]: r.str(LOWER, 3, 10),
  }));
  const g = {
    mul: true,
    logic: true,
    leaf: () =>
      r.pick([
        () => term(`.${id}`, ITERATE_ROWS - 1),
        () => term(`.${k}`, 999),
        () => term(`.${v}`, 9_999),
        () => term(`(.${tags} | length)`, 4),
        () => term(`(.${name} | length)`, 10),
      ])(),
    conds: () => [
      () => `(.${tags} | length ${r.pick(COMPARE)} ${r.int(0, 4)})`,
      () => `(.${tags}[${r.int(0, 2)}] ${r.pick(['>', '<', '>='])} ${r.int(0, 99)})`,
      () => `(.${name} ${r.pick(['<', '>', '<='])} ${q(r.str(LOWER, 1, 3))})`,
      () => `([.${tags}[] | select(. ${r.pick(['>', '<'])} ${r.int(0, 99)})] | length > ${r.int(0, 2)})`,
    ],
  };
  const cond = () => condTerm(r, g, r.int(1, 2));

  /**
   * What one record gives: {t, kind, drawn}, kind one of num (with the term's facts), str, obj (with its keys), arr;
   * `drawn` when its text came from the term grammar (a part whose projection did not selects with one at least).
   */
  const projection = () =>
    r.pick([
      () => ({ ...numTerm(r, g, r.int(1, 3)), kind: 'num', drawn: true }),
      () => ({ ...numTerm(r, g, r.int(1, 3)), kind: 'num', drawn: true }),
      () => ({ t: `.${name}`, kind: 'str' }),
      () => {
        const [a, b] = sliceOf(r, 6, 1, 4);
        return { t: `.${name}[${a}:${b}]`, kind: 'str' };
      },
      () => {
        const keys = [];
        const entries = r.shuffle([id, k, v, tags, name]).slice(0, r.int(1, 3)).map((f) => {
          if (r.chance(0.5)) {
            keys.push(f);
            return f;
          }
          const key = `${fieldName(r)}z`;
          keys.push(key);
          return `${key}: ${numTerm(r, g, r.int(0, 1)).t}`;
        });
        return { t: `{${entries.join(', ')}}`, kind: 'obj', keys, drawn: true };
      },
      () => ({ t: `[${numTerm(r, g, 1).t}, ${numTerm(r, g, 1).t}]`, kind: 'arr', drawn: true }),
      () => ({ ...term(`.${tags}[]`, 99), kind: 'num' }),
      () => ({ ...term(`.${tags}[] | select(. ${r.pick(COMPARE)} ${r.int(0, 99)})`, 99), kind: 'num' }),
      () => {
        const [a, b] = sliceOf(r, 4, 1, 3);
        return { ...term(`.${tags}[${a}:${b}][]`, 99), kind: 'num' };
      },
      () => ({ ...term(`.[] | numbers`, 9_999), kind: 'num' }),
      () => ({ t: `.[] | ${r.pick(['strings', 'arrays', 'scalars', 'iterables'])}`, kind: 'any' }),
      () => ({ t: '.[] | type', kind: 'str' }),
    ])();

  /** One step after the collected array, by what its elements are: [its text, what they are after it, or null]. */
  const post = (p) => {
    const forms = [() => [`.[${sliceOf(r, 40, 1, 30).join(':')}]`, p], () => ['length', null]];
    if (p.kind === 'num') {
      forms.push(
        () => [`map(. * ${r.int(2, 9)})`, { ...p, max: p.max * 9 }],
        () => [`map(select(. ${r.pick(COMPARE)} ${r.int(0, Math.max(1, Math.floor(p.max)))}))`, p],
        () => [`map(. / ${r.pick([2, 4, 8])})`, { ...p, int: false }],
      );
      if (p.int && !p.neg) forms.push(() => [`map(. % ${r.int(2, 9)} == ${r.int(0, 1)})`, { kind: 'any' }]);
    }
    if (p.kind === 'str' || p.kind === 'arr') forms.push(() => ['map(length)', term('', 10_000, { kind: 'num' })]);
    if (p.kind === 'obj') forms.push(() => [`map(.${r.pick(p.keys)})`, { kind: 'any' }], () => ['map(length)', term('', 5, { kind: 'num' })]);
    if (p.kind === 'any') forms.push(() => ['map(type)', { kind: 'str' }]);
    return r.pick(forms)();
  };

  const part = () => {
    let p = projection();
    let text;
    if (r.chance(0.3)) {
      text = `map(select(${cond()}) | ${p.t})`;
    } else {
      let source = r.chance(0.6) ? '.[]' : `.[${sliceOf(r, ITERATE_ROWS, 100, 500).join(':')}][]`;
      for (let i = r.int(p.drawn ? 0 : 1, 2); i > 0; i -= 1) source += ` | select(${cond()})`;
      text = `[${source} | ${p.t}]`;
    }
    for (let i = r.int(0, 2); i > 0 && p !== null; i -= 1) {
      const [step, next] = post(p);
      text += ` | ${step}`;
      p = next;
    }
    return text;
  };
  return { filter: composed(r, part, 3), input };
}

// ---------------------------------------------------------------------------------------------------------------------
// B04-objects: object construction, keys and has over a big array of records. Constructs: literal, shorthand and
// computed keys, `+` and deep-merge `*` of objects, keys, keys_unsorted, has, iteration of object values, a reduce that
// grows one object, variables (no `if`, no `and`/`or`).

const OBJECT_ROWS = 500;

function drawObjects(r) {
  const pool = fieldNames(r, 20);
  const [nm, v, x, y, meta] = pool.slice(0, 5);
  const extra = pool.slice(5);
  const labels = r.distinct(r.int(20, 60), () => word(r));
  const input = Array.from({ length: OBJECT_ROWS }, () => {
    const row = { [nm]: r.pick(labels), [v]: r.int(0, 9_999), [x]: r.int(0, 999), [y]: r.int(0, 999), [meta]: { p: r.int(0, 99), q: word(r) } };
    for (const key of r.shuffle(extra).slice(0, r.int(2, 8))) row[key] = r.chance(0.5) ? r.int(0, 99) : word(r);
    return row;
  });
  const fresh = () => `${fieldName(r)}z`;
  /** `.f` on the record `s` is (`.` or a variable bound to a record). */
  const ref = (s, f) => (s === '.' ? `.${f}` : `${s}.${f}`);

  const numOf = (s) => ({
    add: true,
    mul: true,
    leaf: () =>
      r.pick([
        () => term(ref(s, v), 9_999),
        () => term(ref(s, x), 999),
        () => term(ref(s, y), 999),
        () => term(`${ref(s, meta)}.p`, 99),
        () => term(`(${s} | length)`, 13),
        () => term(`(${ref(s, meta)} | length)`, 2),
        () => term(`(${s} | keys | length)`, 13),
        () => term(`(${ref(s, nm)} | length)`, 9),
      ])(),
  });
  const num = (s, depth = r.int(0, 2)) => numTerm(r, numOf(s), depth);
  const str = (s, depth = r.int(0, 1)) => {
    if (depth <= 0 || r.chance(0.4)) {
      return r.pick([() => ref(s, nm), () => `${ref(s, meta)}.q`, () => q(word(r)), () => `"${r.str(LOWER, 1, 3)}\\(${num(s, 1).t})"`])();
    }
    return `(${str(s, depth - 1)} + ${str(s, depth - 1)})`;
  };
  const value = (s) => (r.chance(0.6) ? num(s).t : str(s));
  /** An object built over the records the subjects name (`.` the record wherever it is one). */
  const obj = (subjects, depth) => {
    const s = () => r.pick(subjects);
    const entry = () =>
      r.pick([
        () => (subjects.includes('.') ? r.pick([nm, v, x, y, meta]) : `${fresh()}: ${value(s())}`),
        () => `${fresh()}: ${value(s())}`,
        () => `(${str(s())}): ${value(s())}`,
        () => `${q(r.str(LOWER, 2, 5))}: ${value(s())}`,
        () => (depth > 0 ? `${fresh()}: ${obj(subjects, depth - 1)}` : `${fresh()}: ${ref(s(), meta)}`),
      ])();
    const forms = [() => `{${Array.from({ length: r.int(1, 4) }, entry).join(', ')}}`, () => ref(s(), meta)];
    if (subjects.includes('.')) forms.push(() => '.');
    if (depth > 0) {
      forms.push(
        () => `(${obj(subjects, depth - 1)} + ${obj(subjects, depth - 1)})`,
        () => `(${obj(subjects, depth - 1)} * ${obj(subjects, depth - 1)})`,
        () => `(${obj(subjects, depth - 1)} + ${obj(subjects, depth - 1)})`,
      );
    }
    return r.pick(forms)();
  };
  /** An object some construction builds (not a record or its meta alone): a few draws, then a literal. */
  const built = (subjects, depth) => {
    for (let i = 0; i < 4; i += 1) {
      const o = obj(subjects, depth);
      if (o.includes('{')) return o;
    }
    return `{${fresh()}: ${value(r.pick(subjects))}}`;
  };
  const key = () => q(r.chance(0.7) ? r.pick(extra) : r.pick([nm, v, x, y, meta, fresh()]));
  /** What is asked of an object: one value. */
  const ask = () =>
    r.pick([
      () => 'keys',
      () => 'keys_unsorted',
      () => `(keys | .[${sliceOf(r, 6, 1, 4).join(':')}])`,
      () => `(keys_unsorted | .[${r.int(0, 3)}])`,
      () => 'length',
      () => '([.[]] | length)',
      () => '([.[] | numbers] | length)',
      () => `has(${key()})`,
      () => `[has(${key()}), has(${key()})]`,
      () => '.',
    ])();
  const select = () =>
    r.pick([
      () => `select(has(${key()}))`,
      () => `select(has(${key()}) | not)`,
      () => {
        const a = num('.', 1);
        return `select(${a.t} ${r.pick(COMPARE)} ${r.int(0, Math.max(1, Math.floor(a.max)))})`;
      },
    ])();

  const part = () =>
    r.pick([
      () => `[.[] | ${r.chance(0.4) ? `${select()} | ` : ''}${built(['.'], r.int(1, 2))} | ${ask()}]`,
      () => `[.[] | . as $o | ${built(['.', '$o'], r.int(1, 2))} | ${ask()}]`,
      () => {
        const grow = r.pick([
          () => `. + {(${str('$r')}): ${value('$r')}}`,
          () => `. + {(${str('$r')}): ${value('$r')}, ${fresh()}: ${value('$r')}}`,
          () => `. * {(${str('$r', 0)}): {(${str('$r', 0)}): ${num('$r').t}}}`,
          () => `. + ${built(['$r'], 1)}`,
        ])();
        const init = r.chance(0.5) ? '{}' : `{${fresh()}: ${r.int(0, 9)}}`;
        return `reduce .[] as $r (${init}; ${grow}) | ${ask()}`;
      },
      () => `map(${built(['.'], 1)}) | .[${sliceOf(r, OBJECT_ROWS, 10, 60).join(':')}]`,
    ])();
  return { filter: composed(r, part, 3), input };
}

// ---------------------------------------------------------------------------------------------------------------------
// B05-reduce: arithmetic in reduce, defs and $-parameters, recursion. Constructs: reduce with number, object and array
// accumulators, `+ - * / %`, comparisons, `if`, defs with filter and `$` parameters, recursive defs, variables, access
// and slices (no length, no select or map, no `and`/`or`).

const REDUCE_ITEMS = 2_000;

function drawReduce(r) {
  const input = { xs: Array.from({ length: REDUCE_ITEMS }, () => (r.chance(0.1) ? r.int(0, 799) / 8 : r.int(0, 9_999))), n: r.int(10, 15) };
  let names = 0;
  const fresh = (prefix) => `${prefix}${r.str(LOWER, 1, 3)}${(names += 1)}`;
  const m = () => r.int(7, 9_973);

  /** The grammar of a term over `leaves` (each a () => term), with `if` on conditions over the same terms. */
  const grammar = (leaves, more = {}) => {
    const g = { add: true, mul: true, leaf: () => r.pick(leaves)(), ...more };
    g.cond = (d) => condTerm(r, { ...g, cond: null }, d);
    return g;
  };
  /** An item of .xs: a whole number up to 9,999 or k/8. */
  const item = (t) => term(t, 9_999, { int: false, frac: 3 });
  const itemTerms = (t) => [() => item(t), () => term(`(${t} * 8)`, 79_992), () => term(String(r.int(1, 99)), 99)];
  /** A term of `g` that `ok` takes: a few draws, then a constant. */
  const bounded = (g, depth, ok) => {
    for (let i = 0; i < 4; i += 1) {
      const a = numTerm(r, g, depth);
      if (ok(a)) return a;
    }
    return term(String(r.int(1, 99)), 99);
  };
  /** A whole, non-negative term under `bound`, naming `must` when given. */
  const wholeUnder = (g, bound, depth, must = '') =>
    bounded(g, depth, (a) => a.int && !a.neg && a.max < bound && a.t.includes(must)).t;
  /** How many operators a term's text holds: a part's terms hold two at least, so none is a bare leaf. */
  const ops = (t) => (t.match(/ [-+*%/] |\bif\b/g) ?? []).length;

  /** A number accumulator `acc`'s update over the item term `$x`: a running sum, or a running remainder. */
  const update = (acc, x, mode, depth) => {
    const g = grammar(itemTerms(x), { forms: null });
    if (depth > 0 && r.chance(0.35)) {
      const c = condTerm(r, grammar([...itemTerms(x), () => term(acc, mode.max, { int: mode.int, neg: mode.neg, frac: 8 })]), 1);
      return `(if ${c} then ${update(acc, x, mode, depth - 1)} else ${update(acc, x, mode, depth - 1)} end)`;
    }
    if (mode.kind === 'sum') {
      const e = bounded(g, r.int(1, 2), (a) => a.max <= 1e6 && a.t.includes(x));
      return `${acc} ${r.pick(['+', '+', '-'])} ${e.t}`;
    }
    const e = wholeUnder(g, 1e6, r.int(1, 2), x);
    return r.pick([() => `((${acc} * ${r.int(2, 31)} + ${e}) % ${mode.m})`, () => `((${acc} + ${e}) % ${mode.m})`])();
  };
  const modeOf = () => {
    if (r.chance(0.5)) return { kind: 'sum', max: 2 ** 36, int: false, neg: true };
    const mod = m();
    return { kind: 'mod', m: mod, max: mod - 1, int: true, neg: false };
  };
  const initOf = (mode) => (mode.kind === 'sum' ? String(r.int(0, 99)) : String(r.int(0, mode.m - 1)));
  const source = () =>
    r.pick([() => '.xs[]', () => '.xs[]', () => `.xs[${sliceOf(r, REDUCE_ITEMS, 300, 1_800).join(':')}][]`])();
  const dotTerm = (depth) => numTerm(r, grammar(itemTerms('.')), depth);

  const parts = [
    // A number accumulator.
    () => {
      const x = fresh('$x');
      const mode = modeOf();
      return `reduce ${source()} as ${x} (${initOf(mode)}; ${update('.', x, mode, 2)})`;
    },
    // An object accumulator: a few fields, each its own update, maybe a running maximum.
    () => {
      const x = fresh('$x');
      const fields = Array.from({ length: r.int(2, 4) }, () => ({ f: `${fieldName(r)}z`, mode: modeOf() }));
      const unique = [...new Map(fields.map((e) => [e.f, e])).values()];
      const init = unique.map((e) => `${e.f}: ${initOf(e.mode)}`);
      const upd = unique.map((e) => `${e.f}: (${update(`.${e.f}`, x, e.mode, 1)})`);
      if (r.chance(0.5)) {
        const top = `${fieldName(r)}y`;
        init.push(`${top}: 0`);
        upd.push(`${top}: (if ${x} ${r.pick(['>', '>='])} .${top} then ${x} else .${top} end)`);
      }
      return `reduce ${source()} as ${x} ({${init.join(', ')}}; {${upd.join(', ')}})`;
    },
    // An array accumulator.
    () => {
      const x = fresh('$x');
      const [m0, m1] = [modeOf(), modeOf()];
      const c = condTerm(r, grammar(itemTerms(x)), 1);
      const both = `[${update('.[0]', x, m0, 0)}, ${update('.[1]', x, m1, 0)}]`;
      const one = `(if ${c} then [${update('.[0]', x, m0, 0)}, .[1]] else [.[0], ${update('.[1]', x, m1, 0)}] end)`;
      return `reduce ${source()} as ${x} ([${initOf(m0)}, ${initOf(m1)}]; ${r.chance(0.5) ? both : one})`;
    },
    // Each item through a term, then a slice of the results.
    () => {
      const e = bounded(grammar(itemTerms('.')), r.int(2, 3), (a) => ops(a.t) >= 2).t;
      return r.chance(0.5)
        ? `[.xs[${sliceOf(r, REDUCE_ITEMS, 100, 400).join(':')}][] | ${e}]`
        : `[.xs[] | ${e}] | .[${sliceOf(r, REDUCE_ITEMS, 5, 60).join(':')}]`;
    },
    // A def with a filter parameter, applied to every item.
    () => {
      const f = fresh('f');
      const x = fresh('$x');
      const body = bounded(grammar(itemTerms('.')), r.int(1, 3), (a) => a.max <= 1e6 && ops(a.t) >= 2).t;
      return `def ${f}(g): reduce .xs[] as ${x} (0; . + (${x} | g)); ${f}(${body})`;
    },
    // A def with `$` parameters, called every step.
    () => {
      const f = fresh('f');
      const x = fresh('$x');
      const mod = m();
      const g = grammar([() => term('$a', mod - 1), () => term('$b', 79_992), () => term(String(r.int(1, 99)), 99)]);
      const body = `(${wholeUnder(g, 1e9, r.int(1, 2), '$b')} + $a * ${r.int(2, 31)}) % ${mod}`;
      const arg = wholeUnder(grammar(itemTerms(x)), 1e6, r.int(1, 2), x);
      return `def ${f}($a; $b): ${body}; reduce ${source()} as ${x} (${r.int(0, mod - 1)}; ${f}(.; ${arg}))`;
    },
    // A recursive def over two smaller calls, from .n (10 to 15).
    () => {
      const f = fresh('f');
      const base = r.pick(['1', String(r.int(2, 9)), `(. + ${r.int(3, 9)})`, '(. * . + 1)']);
      const far = r.pick([2, 2, 3]);
      // Where the recursion goes on, . is at least 1 and at most 16.
      const e = wholeUnder(grammar([() => term('.', 16), () => term(String(r.int(1, 9)), 9)]), 1e4, r.int(1, 2), '.');
      const join = r.pick([
        () => `(. - 1 | ${f}) + (. - ${far} | ${f}) + ${e}`,
        () => `((. - 1 | ${f}) + (. - ${far} | ${f}) + ${e}) % ${m()}`,
        () => `(. - 1 | ${f}) + ((. - ${far} | ${f}) * ${r.int(1, 3)} + ${e}) % ${m()}`,
      ])();
      return `def ${f}: if . ${r.pick(['<', '<='])} ${r.int(1, 3)} then ${base} else ${join} end; .n${r.pick(['', ' - 1', ' + 1'])} | ${f}`;
    },
    // A recursive def down one step at a time, over a slice of small whole numbers.
    () => {
      const f = fresh('f');
      const mod = m();
      const down = grammar([() => term('.', 20), () => term(String(r.int(1, 9)), 9)]);
      const e = wholeUnder(down, 1e6, r.int(1, 2), '.');
      const step = r.pick([
        () => `((. - 1 | ${f}) * ${r.int(2, 9)} + ${e}) % ${mod}`,
        () => `((. - 1 | ${f}) + ${e}) % ${mod}`,
        () => `(if ${condTerm(r, down, 1)} then (. - 1 | ${f}) * ${r.int(2, 9)} else (. - 1 | ${f}) + ${e} end) % ${mod}`,
      ])();
      const [a, b] = sliceOf(r, REDUCE_ITEMS, 50, 200);
      const start = wholeUnder(grammar(itemTerms('.')), TERM_LIMIT, r.int(1, 2), '.');
      return `def ${f}: if . <= 0 then ${r.int(1, 9)} else ${step} end; [.xs[${a}:${b}][] | ${start} % ${r.int(8, 20)} | ${f}]`;
    },
  ];
  return { filter: composed(r, () => r.pick(parts)(), 3), input };
}

// ---------------------------------------------------------------------------------------------------------------------
// B06-generators: foreach, range, limit, first and last, nth, isempty, label and break, `//`, while, until, repeat,
// add, any and all, as streams nested in streams (no `and`/`or`, no try, no defs).

const GENERATOR_ITEMS = 1_500;

function drawGenerators(r) {
  const input = { xs: Array.from({ length: GENERATOR_ITEMS }, () => r.int(0, 999)), n: r.int(100, 400) };
  let names = 0;
  const fresh = (prefix) => `${prefix}${r.str(LOWER, 1, 2)}${(names += 1)}`;

  /** A whole, non-negative term over one item `.` (at most `max`), with small streams inside it. */
  const elem = (max, depth) => {
    const g = {
      add: false,
      mul: true,
      div: false,
      leaf: () => r.pick([() => term('.', max), () => term(String(r.int(1, 99)), 99)])(),
      forms: (d) => [
        () => term(`(. + ${r.int(1, 99)})`, max + 99),
        () => term(`([limit(${r.int(1, 5)}; range(0; . % ${r.int(2, 12)}))] | length)`, 5),
        () => term(`([range(0; . % ${r.int(2, 9)})] | add // 0)`, 36),
        () => term(`([while(. < ${r.int(1_000, 100_000)}; . * ${r.int(2, 4)} + 1)] | length)`, 20),
        () => term(`(until(. > ${r.int(1_000, 100_000)}; . * ${r.int(2, 4)} + 1) % ${r.int(7, 997)})`, 996),
        () => term(`([limit(${r.int(2, 6)}; repeat(. * ${r.int(2, 5)} % ${r.int(7, 97)}))] | add)`, 600),
        () => term(`(first(range(.; . + ${r.int(10, 50)}; ${r.int(2, 7)})) % ${r.int(7, 97)})`, 96),
        () => {
          const c = cond(max, d);
          return term(`(if ${c} then ${elem(max, d).t} else ${elem(max, d).t} end)`, max * 9 + 999);
        },
      ],
    };
    const t = numTerm(r, g, depth);
    return t.int && !t.neg && t.max < 1e7 ? t : term(`(${t.t} % ${r.int(7, 997)})`, 996);
  };
  /** A condition on one item. */
  const cond = (max, depth = 1) => {
    const forms = [
      () => `(. ${r.pick(COMPARE)} ${r.int(0, max)})`,
      () => `(. % ${r.int(2, 9)} ${r.pick(['==', '!='])} ${r.int(0, 1)})`,
      () => `(. * ${r.int(2, 9)} % ${r.int(7, 97)} ${r.pick(['<', '>'])} ${r.int(1, 6)})`,
    ];
    if (depth > 0) forms.push(() => `(${cond(max, depth - 1)} | not)`, () => `(${elem(max, 0).t} ${r.pick(COMPARE)} ${r.int(0, max)})`);
    return r.pick(forms)();
  };

  /**
   * A stream of whole numbers drawn at the input: {t, max, size}, size a bound on its length. `top`: not a bare
   * leaf (a part's stream is built by one form at least).
   */
  const stream = (depth, top = false) => {
    const leaves = [
      () => ({ t: '.xs[]', max: 999, size: GENERATOR_ITEMS }),
      () => {
        const [a, b] = sliceOf(r, GENERATOR_ITEMS, 100, 1_000);
        return { t: `.xs[${a}:${b}][]`, max: 999, size: b - a };
      },
      () => {
        const step = r.int(1, 9);
        const a = r.int(0, 500);
        const b = a + r.int(200, 3_000);
        return { t: `range(${a}; ${b}; ${step})`, max: b, size: Math.ceil((b - a) / step) };
      },
      () => {
        const step = r.int(2, 9);
        const i = fresh('$i');
        return { t: `range(0; .xs | length; ${step}) as ${i} | .xs[${i}]`, max: 999, size: Math.ceil(GENERATOR_ITEMS / step) };
      },
    ];
    if (depth <= 0) return r.pick(leaves)();
    const d = depth - 1;
    return r.pick([
      ...(top ? [] : leaves),
      () => {
        const s = stream(d);
        return { ...s, t: `${s.t} | select(${cond(s.max)})` };
      },
      () => {
        const s = stream(d);
        const e = elem(s.max, r.int(1, 2));
        return { ...s, t: `${s.t} | ${e.t}`, max: e.max };
      },
      () => {
        const s = stream(d);
        const n = r.int(10, 600);
        return { ...s, t: `limit(${n}; ${s.t})`, size: Math.min(n, s.size) };
      },
      () => {
        const s = stream(d);
        const x = fresh('$x');
        const mod = r.int(7, 9_973);
        const [upd, max] = r.pick([
          () => [`(. + ${x}) % ${mod}`, mod],
          () => [`. + 1`, s.size + 9],
          () => [`if ${x} ${r.pick(COMPARE)} ${r.int(0, s.max)} then . + ${x} else . end`, 9 + s.max * s.size],
          () => [`(. * ${r.int(2, 9)} + ${x}) % ${mod}`, mod],
        ])();
        const extract = r.pick([
          () => '',
          () => '; .',
          () => `; select(. % ${r.int(2, 9)} == 0)`,
          () => `; ${x}`,
          () => `; . % ${r.int(7, 97)}`,
        ])();
        return { t: `foreach (${s.t}) as ${x} (${r.int(0, 9)}; ${upd}${extract})`, max: Math.max(max, s.max), size: s.size };
      },
      () => {
        const s = stream(d);
        const l = fresh('$out');
        return { ...s, t: `label ${l} | ${s.t} | if ${cond(s.max)} then ., break ${l} else . end` };
      },
      () => {
        const s = stream(d);
        const c = r.int(0, 99);
        return { ...s, t: `(${s.t} | select(${cond(s.max)})) // ${c}`, size: s.size + 1 };
      },
    ])();
  };

  /** A stream summed up to one value. */
  const part = () => {
    const s = stream(r.int(1, 3), true);
    return r.pick([
      () => `[${s.t}]`,
      () => `[${s.t}] | length`,
      () => `[${s.t}] | .[${sliceOf(r, 200, 5, 100).join(':')}]`,
      () => `[${s.t}] | add`,
      () => {
        const v = fresh('$v');
        return `reduce (${s.t}) as ${v} (0; . + ${v})`;
      },
      () => `[first(${s.t}), last(${s.t})]`,
      () => `[nth(${r.int(0, 50)}; ${s.t})]`,
      () => `isempty(${s.t} | select(${cond(s.max)}))`,
      () => `[any(${s.t}; ${cond(s.max)}), all(${s.t}; ${cond(s.max)})]`,
      () => `[${s.t} | ${cond(s.max)}] | [any, all]`,
      () => `[limit(${r.int(1, 30)}; ${s.t})]`,
      () => `[${s.t} | [limit(${r.int(1, 4)}; range(0; . % 10))] | length]`,
    ])();
  };
  return { filter: composed(r, part, 3), input };
}

// ---------------------------------------------------------------------------------------------------------------------
// B07-paths: path expressions, paths, getpath and setpath, del and delpaths, `|=`, `=`, the arithmetic updates and
// `..` over a nested document: two or three updates in a row, then a summary (no `if`, no `and`/`or`, no try).

const PATH_ITEMS = 200;

function drawPaths(r) {
  const items = Array.from({ length: PATH_ITEMS }, (_, i) => ({
    id: i,
    k: r.int(0, 999),
    v: r.int(0, 999),
    sub: { x: r.int(0, 99), y: r.list(0, 5, () => r.int(0, 99)), z: { w: word(r), on: r.chance(0.5) } },
  }));
  const input = { items, meta: { name: word(r), tags: r.list(2, 6, () => word(r)), counts: { a: r.int(0, 9), b: r.int(0, 9) } } };
  const t = () => r.int(0, 999);

  /** A condition on one item. */
  const itemCond = () =>
    r.pick([
      () => `.${r.pick(['k', 'v', 'id'])} ${r.pick(COMPARE)} ${t()}`,
      () => `.sub.x ${r.pick(COMPARE)} ${r.int(0, 99)}`,
      () => `.sub.y | length ${r.pick(COMPARE)} ${r.int(0, 5)}`,
      () => '.sub.z.on',
      () => '.sub.z.on | not',
      () => `.sub.z.w ${r.pick(['<', '>'])} ${q(r.str(LOWER, 1, 2))}`,
      () => `.k % ${r.int(2, 9)} == ${r.int(0, 1)}`,
      () => `has(${q(r.pick(['sub', 'k', 'nope']))})`,
    ])();

  /**
   * The program as it is drawn: whether items may have been removed (an index then might name none), and whether a
   * number may have gone below zero (no `%` after that), and whether an update at an index of `.sub.y` may have padded
   * it with nulls (its items are then nullable too).
   */
  const state = { intact: true, signed: false, padded: false };
  /** A path to numbers: {t, nullable} (nullable: it may name a place holding null, where only `+` is safe). */
  const numPath = () =>
    r.pick([
      () => ({ t: `.items[].${r.pick(['v', 'k'])}`, nullable: false }),
      () => ({ t: `(.items[] | select(${itemCond()}) | .${r.pick(['v', 'k', 'sub.x'])})`, nullable: false }),
      () => ({ t: '.items[].sub.x', nullable: false }),
      () => ({ t: '.items[].sub.y[]', nullable: state.padded }),
      () => ({ t: `(.items[] | select(${itemCond()}) | .sub.y[])`, nullable: state.padded }),
      () => {
        state.padded = true;
        return { t: `.items[].sub.y[${r.int(0, 2)}]`, nullable: true };
      },
      () => ({ t: `(.items[] | .v, .sub.x)`, nullable: false }),
      () => ({ t: '.meta.counts[]', nullable: false }),
      () => ({ t: `.meta.counts.${r.pick(['a', 'b'])}`, nullable: false }),
      () => ({ t: '(.. | numbers)', nullable: false }),
      () => ({ t: '(.items[] | .. | numbers)', nullable: false }),
      () => (state.intact ? { t: `.items[${r.int(0, 9)}].${r.pick(['v', 'k', 'sub.x'])}`, nullable: false } : { t: '.items[].v', nullable: false }),
    ])();
  const strPath = () => r.pick(['.meta.name', '.meta.tags[]', '.items[].sub.z.w', `(.items[] | select(${itemCond()}) | .sub.z.w)`]);

  const transform = () =>
    r.pick([
      () => {
        const p = numPath();
        const forms = [() => `. + ${r.int(1, 99)}`, () => `${r.int(0, 9)} + .`];
        if (!p.nullable) forms.push(() => `. * ${r.int(2, 5)}`, () => `(. + ${r.int(1, 9)}) * ${r.int(2, 3)}`);
        if (!p.nullable && !state.signed) forms.push(() => `. % ${r.int(7, 97)}`);
        if (!p.nullable) forms.push(() => `. - ${r.int(1, 99)}`);
        const u = r.pick(forms)();
        if (u.includes('-')) state.signed = true;
        return `${p.t} |= ${u}`;
      },
      () => {
        const p = numPath();
        const ops = ['+=', '//='];
        if (!p.nullable) ops.push('*=', '-=');
        if (!p.nullable && !state.signed) ops.push('%=');
        const op = r.pick(ops);
        if (op === '-=') state.signed = true;
        return `${p.t} ${op} ${op === '*=' ? r.int(2, 5) : op === '%=' ? r.int(7, 97) : r.int(1, 99)}`;
      },
      () => `${numPath().t} = ${r.pick([String(r.int(0, 99)), '.meta.counts.a', '.meta.counts.b'])}`,
      () => `${strPath()} |= ${r.pick([`. + ${q(r.str(LOWER, 1, 3))}`, `${q(r.str(LOWER, 1, 3))} + .`, `"<\\(.)>"`])}`,
      () => `reduce path(${numPath().t}) as $p (.; setpath($p; getpath($p) + ${r.int(1, 9)}))`,
      () => {
        state.intact = false;
        return `del(.items[] | select(${itemCond()}))`;
      },
      () => r.pick(['del(.items[].sub.z)', `del(.items[].sub.y[${r.int(0, 2)}])`, `del(.meta.tags[${r.int(0, 1)}])`, `del(.items[] | .sub.y[] | select(. > ${r.int(0, 99)}))`]),
      () => 'delpaths([paths(numbers) | select(length > 4)])',
      () => `.meta.counts |= map_values(. + ${r.int(1, 9)})`,
      () => {
        state.intact = false;
        return `.items |= map(select(${itemCond()}))`;
      },
      () => `.items |= map(.${r.pick(['v', 'k'])} += ${r.int(1, 99)})`,
      () => `.items[] |= (.${r.pick(['v', 'k'])} = .${r.pick(['id', 'sub.x'])})`,
      () => `(.items[] | .sub.y) |= .[0:${r.int(1, 4)}]`,
      () => (state.intact ? `setpath(["items", ${r.int(0, 9)}, ${q(r.pick(['v', 'k']))}]; .meta.counts.${r.pick(['a', 'b'])})` : '.meta.counts.a += 1'),
    ])();

  /** What is left to say about the document: one small value. */
  const summary = () =>
    r.pick([
      () => `[.items[] | .${r.pick(['v', 'k', 'sub.x'])}] | .[${sliceOf(r, 100, 10, 80).join(':')}]`,
      () => '[paths] | length',
      () => `[paths(type == ${q(r.pick(['number', 'string', 'array', 'boolean']))})] | length`,
      () => `[paths(numbers)] | .[${sliceOf(r, 300, 2, 10).join(':')}]`,
      () => `[.. | ${r.pick(['numbers', 'strings', 'arrays', 'objects'])}] | length`,
      () => '[.items[].sub.y | length]',
      () => '.items | length',
      () => '[.items[] | keys | length]',
      () => `[path(.items[] | select(${itemCond()}) | .sub.y[])] | length`,
      () => `[getpath(["items", ${r.int(0, PATH_ITEMS - 1)}, "sub", "x"], ["meta", "name"], ["meta", "nope", "x"])]`,
      () => `pick(.meta.counts, .meta.${r.pick(['name', 'tags'])})`,
      () => '[.meta.counts[], (.meta.tags | length)]',
    ])();

  const part = () => {
    state.intact = true;
    state.signed = false;
    state.padded = false;
    const steps = Array.from({ length: r.int(2, 3) }, transform);
    return `${steps.join(' | ')} | ${summary()}`;
  };
  return { filter: composed(r, part, 3), input };
}

// ---------------------------------------------------------------------------------------------------------------------
// B08-strings: string builtins and the @text, @json, @html and @uri formats over many strings: chains of stages, some
// of them nested inside split and join (no access or slices, no comparisons, no variables).

const STRING_ROWS = 500;
/** Characters a phrase draws besides words: punctuation the formats escape, spaces the trims cut. */
const PUNCT = [' ', ' ', ', ', '-', '<', '>', '&', "'", '"', '/', '?', '=', '%'];

function phrase(r, sep) {
  const parts = r.list(1, 8, () => (r.chance(0.8) ? word(r) : r.pick(PUNCT)));
  let s = parts.join(r.chance(0.3) ? sep : ' ');
  if (r.chance(0.2)) s = `  ${s}`;
  if (r.chance(0.2)) s = `${s} `;
  return s;
}

function drawStrings(r) {
  const sep = r.pick([',', ';', '|', '::', ' / ']);
  const input = Array.from({ length: STRING_ROWS }, () => phrase(r, sep));
  const affix = () => q(r.chance(0.8) ? r.str(LOWER, 1, 2) : r.pick([' ', '<', '-', ...UPPER.slice(0, 4)]));
  const joiner = () => q(r.pick(['-', ',', '', ' / ', '|', r.str(LOWER, 1, 2)]));
  const splitOn = () => q(r.pick([sep, sep, ' ', ',', '-']));
  const lit = () => r.str(LOWER + ' -', 0, 4);

  /** A string to string stage; `depth` bounds the stages nested inside split and join. */
  const stage = (depth) =>
    r.pick([
      () => 'ascii_downcase',
      () => 'ascii_upcase',
      () => `ltrimstr(${affix()})`,
      () => `rtrimstr(${affix()})`,
      () => `trimstr(${affix()})`,
      () => r.pick(['trim', 'ltrim', 'rtrim']),
      () => `"${lit()}\\(.)${lit()}"`,
      () => `@${r.pick(['text', 'json', 'html', 'uri'])} "${lit()}\\(.)${lit()}"`,
      () => `@${r.pick(['html', 'uri', 'json', 'text'])}`,
      () => 'tojson',
      () => `. + ${q(lit())}`,
      () => `${q(lit())} + .`,
      () => `(split(${splitOn()}) | join(${joiner()}))`,
      () => `(explode | map(. + ${r.int(1, 3)}) | implode)`,
      () => (depth > 0 ? `(split(${splitOn()}) | map(${chain(depth - 1, 1, 3)}) | join(${joiner()}))` : 'tostring'),
      () => (depth > 0 ? `([., (${chain(depth - 1, 1, 2)})] | join(${joiner()}))` : 'ascii_downcase'),
    ])();
  const chain = (depth, lo, hi) => Array.from({ length: r.int(lo, hi) }, () => stage(depth)).join(' | ');
  /** What one string ends as. */
  const end = () =>
    r.pick([
      () => '.',
      () => 'length',
      () => 'utf8bytelength',
      () => '(explode | length)',
      () => `startswith(${affix()})`,
      () => `endswith(${affix()})`,
      () => `(split(${splitOn()}) | length)`,
      () => '(tojson | length)',
      () => '(length | tostring)',
    ])();
  const keep = () => r.pick([`select(startswith(${affix()}))`, `select(endswith(${affix()}) | not)`, `select(${chain(0, 1, 1)} | startswith(${affix()}))`]);

  const part = () =>
    r.pick([
      () => `[.[] | ${chain(1, 2, 4)} | ${end()}]`,
      () => `[.[] | ${keep()} | ${chain(1, 1, 3)} | ${end()}] | ${r.pick(['length', '.'])}`,
      () => `map(${chain(1, 2, 3)}) | join(${joiner()}) | ${r.pick(['length', 'utf8bytelength', '(explode | length)', `(split(${splitOn()}) | length)`])}`,
      () => `[.[] | ${chain(1, 2, 3)} | length | tostring] | join(",")`,
    ])();
  return { filter: composed(r, part, 3), input };
}

// ---------------------------------------------------------------------------------------------------------------------
// B09-sort: sort, sort_by, group_by, unique, unique_by, min, max, min_by and max_by over a big array: a chain of them
// on the records, by keys drawn from a small grammar, then a summary (no comparisons, no variables, no `if`).

const SORT_ROWS = 1_000;

function mixed(r, depth) {
  const kinds = depth > 0 ? 7 : 5;
  switch (r.int(0, kinds - 1)) {
    case 0:
      return null;
    case 1:
      return r.chance(0.5);
    case 2:
      return r.chance(0.2) ? r.int(0, 799) / 8 : r.int(0, 999);
    case 3:
    case 4:
      return word(r);
    case 5:
      return r.list(0, 3, () => mixed(r, depth - 1));
    default: {
      const o = {};
      for (const key of r.distinct(r.int(0, 3), () => r.pick(['a1', 'b2', 'c3', 'd4', 'e5']))) o[key] = mixed(r, depth - 1);
      return o;
    }
  }
}

function drawSort(r) {
  const [id, k, nm, v, mix] = fieldNames(r, 5);
  const names = r.distinct(r.int(50, 300), () => word(r));
  const input = Array.from({ length: SORT_ROWS }, (_, i) => ({
    [id]: i,
    [k]: r.int(0, 99),
    [nm]: r.pick(names),
    [v]: r.chance(0.3) ? r.int(0, 7_999) / 8 : r.int(0, 9_999),
    [mix]: mixed(r, 2),
  }));
  const g = {
    add: true,
    mul: true,
    leaf: () =>
      r.pick([
        () => term(`.${k}`, 99),
        () => term(`.${id}`, SORT_ROWS - 1),
        () => term(`.${v}`, 9_999, { int: false, frac: 3 }),
        () => term(`(.${nm} | length)`, 12),
      ])(),
  };
  /** A key of one record. */
  const key = (depth = 1) =>
    r.pick([
      () => `.${k}`,
      () => `.${nm}`,
      () => `.${v}`,
      () => `.${mix}`,
      () => numTerm(r, g, r.int(1, 2)).t,
      () => `(0 - .${r.pick([v, k])})`,
      () => `(.${nm} | length)`,
      () => `(.${mix} | type)`,
      () => (depth > 0 ? `[${key(depth - 1)}, ${key(depth - 1)}]` : `.${id}`),
      () => `{${fieldName(r)}: .${r.pick([k, nm])}, ${fieldName(r)}: .${mix}}`,
    ])();
  const fresh = () => `${fieldName(r)}z`;
  /** One step on an array of records, which keeps it one. */
  const step = () =>
    r.pick([
      () => `sort_by(${key()})`,
      () => `sort_by(${key()}, ${key(0)})`,
      () => `unique_by(${key()})`,
      () => `.[${sliceOf(r, SORT_ROWS, 50, 800).join(':')}]`,
      () => `sort_by(${key()}) | .[${sliceOf(r, SORT_ROWS, 100, 900).join(':')}]`,
      () => `group_by(${key()}) | map(${r.pick(['.[0]', '.[-1]', `min_by(${key()})`, `max_by(${key()})`])})`,
    ])();
  /** What an array of records ends as. */
  const end = () =>
    r.pick([
      () => `map(.${id}) | .[${sliceOf(r, 200, 5, 80).join(':')}]`,
      () => 'length',
      () => `[min_by(${key()}), max_by(${key()})] | map(.${id})`,
      () => `map(${key()}) | sort | .[${sliceOf(r, 200, 5, 60).join(':')}]`,
      () => `map(${key()}) | unique | .[${sliceOf(r, 100, 5, 40).join(':')}]`,
      () => `map(${key()}) | unique | length`,
      () => `map(${key()}) | [min, max]`,
      () => {
        const [a, b] = [fresh(), fresh()];
        return `group_by(${key()}) | map({${a}: (.[0] | ${key(0)}), ${b}: length}) | sort_by(${r.pick([`.${b}`, `(0 - .${b})`, `.${a}`])}) | .[${sliceOf(r, 50, 3, 20).join(':')}]`;
      },
      () => `group_by(${key()}) | map(length) | ${r.pick(['sort', 'unique', 'max', '[min, max]', 'length'])}`,
    ])();
  const part = () => `${Array.from({ length: r.int(1, 2) }, step).map((s) => `${s} | `).join('')}${end()}`;
  return { filter: composed(r, part, 3), input };
}

// ---------------------------------------------------------------------------------------------------------------------
// B10-regex: test, match, capture, scan, split, splits, sub and gsub over many strings, every pattern drawn from a small
// grammar of regular expressions: classes, literals, quantifiers, groups (named or not), alternation and anchors, kept
// to what jq's Oniguruma and JavaScript's RegExp read alike. No pattern matches the empty string, and none nests one
// quantifier inside another.

const REGEX_ROWS = 400;

function regexLine(r) {
  const parts = r.list(2, 7, () =>
    r.pick([
      () => word(r),
      () => `${r.str(LOWER, 2, 6)}-${r.int(0, 9_999)}`,
      () => `${r.pick(UPPER)}${r.str(LOWER, 1, 6)}`,
      () => String(r.int(0, 99_999)),
      () => `${r.str(LOWER, 1, 4)}_${r.int(0, 99)}`,
    ])(),
  );
  return parts.join(r.pick([' ', ', ', ',', '  ', '; ']));
}

function drawRegex(r) {
  const input = Array.from({ length: REGEX_ROWS }, () => regexLine(r));
  /** Letters a pattern may name: no `s` or `k`, whose case-folded matches differ between the two engines. */
  const PLAIN = 'abcdefghijlmnopqrtuvwxyz';
  let groups = 0;

  /** A regular expression: {src, named: [names]}; `caseless` keeps it to what the `i` flag folds alike. */
  const regex = (caseless) => {
    const named = [];
    const atom = () =>
      r.pick([
        () => '[a-z]',
        () => '[A-Z]',
        () => '[aeiou]',
        () => '\\d',
        () => '[0-9]',
        () => '\\s',
        () => '[^ ,;]',
        () => '[a-z_]',
        () => r.pick(['-', '_', ',', ';']),
        () => r.str(PLAIN, 1, 2),
        () => (caseless ? '[0-9]' : r.pick(WIDE)),
        () => '.',
      ])();
    /** A sequence of atoms: at least one is not optional, so no sequence matches the empty string. */
    const seq = (depth) => {
      const n = r.int(1, 3);
      const items = [];
      const must = r.int(0, n - 1);
      for (let i = 0; i < n; i += 1) {
        const inner = depth > 0 && r.chance(0.3);
        let body;
        if (inner) {
          const alts = Array.from({ length: r.int(1, 2) }, () => seq(depth - 1)).join('|');
          const kind = r.pick(['named', 'plain', 'none']);
          if (kind === 'named') {
            const name = `${r.str(PLAIN, 1, 2)}${(groups += 1)}`;
            named.push(name);
            body = `(?<${name}>${alts})`;
          } else body = kind === 'plain' ? `(${alts})` : `(?:${alts})`;
          items.push(i === must ? body : `${body}${r.pick(['', '', '?'])}`);
        } else {
          body = atom();
          const quant = i === must ? r.pick(['', '+', '{2}', '{1,3}']) : r.pick(['', '+', '*', '?', '{1,3}', '{2}']);
          items.push(`${body}${quant}`);
        }
      }
      return items.join('');
    };
    let src = seq(r.int(1, 2));
    if (r.chance(0.2)) src = `^${src}`;
    if (r.chance(0.15)) src = `${src}$`;
    if (r.chance(0.2)) src = `${src}|${seq(0)}`;
    return { src, named };
  };
  const flagged = (flags) => {
    const caseless = flags.includes('i');
    return { ...regex(caseless), flags };
  };
  const re = () => flagged(r.pick(['', '', 'i']));
  const args = (x, extra = '') => (x.flags || extra ? `${q(x.src)}; ${q(x.flags + extra)}` : q(x.src));
  /** A replacement: a literal, or an interpolation of the named groups (null where a group took no part). */
  const replacement = (x) => {
    if (x.named.length === 0 || r.chance(0.3)) return q(r.str(`${LOWER}<>#_ `, 0, 3));
    const name = r.pick(x.named);
    return r.pick([`"<\\(.${name})>"`, `"#\\(.${name} | length)"`, `"\\(.${name})${r.str(LOWER, 0, 2)}"`]);
  };

  /** A string to string step. */
  const rewrite = () => {
    const x = re();
    return r.pick([() => `sub(${q(x.src)}; ${replacement(x)}${x.flags ? `; ${q(x.flags)}` : ''})`, () => `gsub(${q(x.src)}; ${replacement(x)}${x.flags ? `; ${q(x.flags)}` : ''})`])();
  };
  /** What one line ends as; `plain` allows the ends that hold no pattern (after a rewrite, which holds one). */
  const end = (plain) => {
    const x = re();
    const ends = [
      () => `test(${args(x)})`,
      () => `[match(${args(x, 'g')}) | .${r.pick(['offset', 'length', 'string'])}]`,
      () => `[match(${args(x, 'g')}) | .captures | length]`,
      () => `[match(${args(x, 'g')}) | .captures[] | .offset]`,
      () => `capture(${args(x)})`,
      () => `[capture(${args(x, 'g')})]`,
      () => `[scan(${args(x)})]`,
      () => `[scan(${args(x)})] | length`,
      () => `split(${q(x.src)}; ${x.flags ? q(x.flags) : 'null'})`,
      () => `split(${q(x.src)}; ${x.flags ? q(x.flags) : 'null'}) | length`,
      () => `[splits(${args(x)})] | length`,
    ];
    if (plain) ends.push(() => '.', () => 'length');
    return r.pick(ends)();
  };
  const part = () => {
    const steps = Array.from({ length: r.int(0, 2) }, rewrite);
    const keep = r.chance(0.3) ? `select(test(${args(re())})${r.chance(0.3) ? ' | not' : ''}) | ` : '';
    const body = [...steps, end(steps.length > 0)].join(' | ');
    return r.pick([() => `[.[] | ${keep}${body}]`, () => `[.[] | ${keep}${body}] | length`, () => `map(${body})`])();
  };
  return { filter: composed(r, part, 3), input };
}

// ---------------------------------------------------------------------------------------------------------------------
// The families.

/**
 * Each family's draw, by id (design/bench.json lists the same ids, with each family's needs and instance count).
 * `cold: true` marks a cold-start family, whose instances are {filters, input}.
 */
export const DRAWS = Object.freeze({
  'B01-compile': { draw: drawCompile, cold: false },
  'B02-cold-start': { draw: drawColdStart, cold: true },
  'B03-iterate': { draw: drawIterate, cold: false },
  'B04-objects': { draw: drawObjects, cold: false },
  'B05-reduce': { draw: drawReduce, cold: false },
  'B06-generators': { draw: drawGenerators, cold: false },
  'B07-paths': { draw: drawPaths, cold: false },
  'B08-strings': { draw: drawStrings, cold: false },
  'B09-sort': { draw: drawSort, cold: false },
  'B10-regex': { draw: drawRegex, cold: false },
});

/** A seed: 1 to 128 of letters, digits, `.`, `_` and `-` (a check's seed is hex). */
export const SEED_PATTERN = /^[0-9A-Za-z._-]{1,128}$/;

/** Whether `family` is a cold-start family; throws on an unknown family. */
export function isCold(family) {
  return drawOf(family).cold;
}

function drawOf(family) {
  if (typeof family !== 'string' || !Object.hasOwn(DRAWS, family)) throw new Error(`no benchmark family ${String(family)}`);
  return DRAWS[family];
}

/** Instance `index` (0, 1, ...) of `family` under `seed`. */
export function instance(family, seed, index) {
  const { draw } = drawOf(family);
  if (typeof seed !== 'string' || !SEED_PATTERN.test(seed)) throw new Error(`a seed is 1 to 128 of [0-9A-Za-z._-], not ${JSON.stringify(seed)}`);
  if (!Number.isSafeInteger(index) || index < 0) throw new Error(`an instance index is a whole number, not ${index}`);
  return draw(rngOf(`spec-jq/bench/v1\n${family}\n${seed}\n${index}`));
}

/** The first `count` instances of `family` under `seed`. */
export function instances(family, seed, count) {
  return Array.from({ length: count }, (_, i) => instance(family, seed, i));
}

/** design/bench.json, parsed. */
export function readDesign(url = DESIGN_URL) {
  return JSON.parse(readFileSync(url, 'utf8'));
}

// ---------------------------------------------------------------------------------------------------------------------
// The command line.

function main(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = { '--family': 'family', '--seed': 'seed', '--instances': 'instances' }[argv[i]];
    const value = argv[i + 1];
    if (!key || value === undefined || Object.hasOwn(opts, key)) {
      process.stderr.write('usage: node tools/bench-gen.mjs --family <id> --seed <seed> [--instances <n>]\n');
      process.exit(1);
    }
    opts[key] = value;
  }
  try {
    const design = readDesign();
    const fam = design.families.find((f) => f.id === opts.family);
    if (!fam) throw new Error(`no benchmark family ${String(opts.family)} in design/bench.json`);
    if (opts.instances !== undefined && !/^[1-9][0-9]{0,5}$/.test(opts.instances)) throw new Error('--instances takes a positive whole number');
    const count = opts.instances === undefined ? fam.instances : Number(opts.instances);
    for (let i = 0; i < count; i += 1) process.stdout.write(`${JSON.stringify(instance(fam.id, opts.seed ?? '', i))}\n`);
  } catch (err) {
    process.stderr.write(`bench-gen.mjs: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main(process.argv.slice(2));
