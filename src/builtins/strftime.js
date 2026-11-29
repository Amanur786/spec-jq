// L75-strftime: strftime(fmt), todate, todateiso8601 in UTC / C locale.

import { utf8Length } from '../core/dump.js';
import { JqError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { builtinOf, defineBuiltin } from '../core/registry.js';

const DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_PATTERN = '%Y-%m-%dT%H:%M:%SZ';

const z2 = (n) => String(n).padStart(2, '0');
const z3 = (n) => String(n).padStart(3, '0');
const z4 = (n) => (n < 0 ? `-${String(-n).padStart(4, '0')}` : String(n).padStart(4, '0'));
const sp2 = (n) => String(n).padStart(2, ' ');
const modPos = (a, b) => ((a % b) + b) % b;
const leapYear = (y) => modPos(y, 4) === 0 && (modPos(y, 100) !== 0 || modPos(y, 400) === 0);

function normalizeBrokenTime(arr) {
  const f = [0, 0, 0, 0, 0, 0];
  const count = Math.min(arr.length, 8);
  for (let i = 0; i < count; i += 1) {
    const el = arr[i];
    if (typeof el !== 'number' || Number.isNaN(el)) {
      throw new JqError('strftime/1 requires parsed datetime inputs');
    }
    if (i < 6) {
      const adj = i === 0 ? el - 1900 : el;
      f[i] = Math.trunc(Math.min(Math.max(adj, -2147483648), 2147483647));
    }
  }
  const dt = new Date(0);
  dt.setUTCFullYear(1900 + f[0], f[1], f[2]);
  dt.setUTCHours(f[3], f[4], f[5], 0);
  const year = dt.getUTCFullYear();
  const jan1 = new Date(0);
  jan1.setUTCFullYear(year, 0, 1);
  jan1.setUTCHours(0, 0, 0, 0);
  const epoch = Math.trunc(dt.getTime() / 1000);
  const yday = Math.floor((dt.getTime() - jan1.getTime()) / 86400000);
  return {
    year,
    mon: dt.getUTCMonth(),
    mday: dt.getUTCDate(),
    hour: dt.getUTCHours(),
    min: dt.getUTCMinutes(),
    sec: dt.getUTCSeconds(),
    wday: dt.getUTCDay(),
    yday,
    epoch,
  };
}

function computeIsoWeek(tm) {
  const isoDow = tm.wday === 0 ? 7 : tm.wday;
  const thuDay = tm.yday + (4 - isoDow);
  if (thuDay < 0) {
    const prevY = tm.year - 1;
    return [prevY, Math.trunc((thuDay + (leapYear(prevY) ? 366 : 365)) / 7) + 1];
  }
  const curLen = leapYear(tm.year) ? 366 : 365;
  if (thuDay >= curLen) return [tm.year + 1, Math.trunc((thuDay - curLen) / 7) + 1];
  return [tm.year, Math.trunc(thuDay / 7) + 1];
}

const hr12Of = (tm) => (tm.hour % 12 === 0 ? 12 : tm.hour % 12);
const amPmOf = (tm) => (tm.hour < 12 ? 'AM' : 'PM');
const mdySlash = (tm) => `${z2(tm.mon + 1)}/${z2(tm.mday)}/${z2(modPos(tm.year, 100))}`;
const hmsColon = (tm) => `${z2(tm.hour)}:${z2(tm.min)}:${z2(tm.sec)}`;

const SPEC_MAP = {
  a: (tm) => DAYS_SHORT[tm.wday],
  A: (tm) => DAYS_FULL[tm.wday],
  b: (tm) => MONTHS_SHORT[tm.mon],
  h: (tm) => MONTHS_SHORT[tm.mon],
  B: (tm) => MONTHS_FULL[tm.mon],
  c: (tm) => `${DAYS_SHORT[tm.wday]} ${MONTHS_SHORT[tm.mon]} ${sp2(tm.mday)} ${hmsColon(tm)} ${tm.year}`,
  C: (tm) => z2(Math.trunc(tm.year / 100)),
  d: (tm) => z2(tm.mday),
  D: mdySlash,
  e: (tm) => sp2(tm.mday),
  F: (tm) => `${z4(tm.year)}-${z2(tm.mon + 1)}-${z2(tm.mday)}`,
  G: (tm) => z4(computeIsoWeek(tm)[0]),
  g: (tm) => z2(modPos(computeIsoWeek(tm)[0], 100)),
  H: (tm) => z2(tm.hour),
  I: (tm) => z2(hr12Of(tm)),
  j: (tm) => z3(tm.yday + 1),
  m: (tm) => z2(tm.mon + 1),
  M: (tm) => z2(tm.min),
  n: () => '\n',
  p: amPmOf,
  r: (tm) => `${z2(hr12Of(tm))}:${z2(tm.min)}:${z2(tm.sec)} ${amPmOf(tm)}`,
  R: (tm) => `${z2(tm.hour)}:${z2(tm.min)}`,
  s: (tm) => String(tm.epoch),
  S: (tm) => z2(tm.sec),
  t: () => '\t',
  T: hmsColon,
  u: (tm) => String(tm.wday === 0 ? 7 : tm.wday),
  U: (tm) => z2(Math.trunc((tm.yday + 7 - tm.wday) / 7)),
  V: (tm) => z2(computeIsoWeek(tm)[1]),
  w: (tm) => String(tm.wday),
  W: (tm) => z2(Math.trunc((tm.yday + 7 - modPos(tm.wday + 6, 7)) / 7)),
  x: mdySlash,
  X: hmsColon,
  y: (tm) => z2(modPos(tm.year, 100)),
  Y: (tm) => String(tm.year),
  z: () => '+0000',
  Z: () => 'GMT',
  '%': () => '%',
};

function expandFormat(tm, rawFmt) {
  const cut = rawFmt.indexOf('\u0000');
  const fmt = cut >= 0 ? rawFmt.slice(0, cut) : rawFmt;
  if (fmt.length === 0) return '';
  const limitBytes = utf8Length(fmt) + 99;
  let res = '';
  for (let i = 0; i < fmt.length; i += 1) {
    if (fmt[i] !== '%') {
      res += fmt[i];
    } else if (i + 1 >= fmt.length) {
      res += '%';
    } else {
      i += 1;
      const prefix = (fmt[i] === 'E' || fmt[i] === 'O') && i + 1 < fmt.length ? fmt[i++] : '';
      const fn = Object.hasOwn(SPEC_MAP, fmt[i]) ? SPEC_MAP[fmt[i]] : null;
      res += fn ? fn(tm) : `%${prefix}${fmt[i]}`;
    }
  }
  if (res.length === 0 || utf8Length(res) > limitBytes) {
    throw new JqError('strftime/1: unknown system failure');
  }
  return res;
}

function runStrftime(input, fmt) {
  let parts = input;
  if (typeof input === 'number') {
    parts = builtinOf('gmtime', 0).fn(input);
  } else if (!Array.isArray(input)) {
    throw new JqError('strftime/1 requires parsed datetime inputs');
  }
  if (typeof fmt !== 'string') {
    throw new JqError('strftime/1 requires a string format');
  }
  return expandFormat(normalizeBrokenTime(parts), fmt);
}

function* strftimeGen(input, [fmtArg]) {
  for (const fmt of evaluate(fmtArg.node, input, fmtArg.env)) {
    yield runStrftime(input, fmt);
  }
}

defineBuiltin({ name: 'strftime', arity: 1, gen: strftimeGen });
defineBuiltin({ name: 'todateiso8601', arity: 0, fn: (input) => runStrftime(input, ISO_PATTERN) });
defineBuiltin({ name: 'todate', arity: 0, fn: (input) => runStrftime(input, ISO_PATTERN) });
