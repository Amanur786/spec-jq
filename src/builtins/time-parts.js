// L74-time-parts: the builtins gmtime and mktime, broken-down time in UTC. Its row is in DESIGN.md "Leaves". Original
// code, written from the behaviour of the jq-1.8.2 binary on Linux and from jq's own (MIT) src/builtin.c.
//
//   gmtime   a number of seconds since the epoch -> [year, month (0-11), day (1-31), hours, minutes, seconds, weekday
//            (0 = Sunday), day of the year (0-365)] in the proleptic Gregorian calendar. The whole seconds are the
//            number truncated toward zero and the seconds field gets the fraction `x - floor(x)` added, so -1.5 gives
//            59.5 seconds of 1969-12-31T23:59. Anything but a number raises `gmtime() requires numeric inputs`; a
//            time whose year less 1900 does not fit a 32-bit int raises `error converting number of seconds since
//            epoch to datetime`. The year is written as a 32-bit int sum (year - 1900) + 1900.
//   mktime   a broken-down time -> seconds since the epoch. Up to 8 elements are read (fewer is fine, the rest are
//            0); each must be a number, cut to a 32-bit int (saturating, toward zero; the year less 1900 first).
//            Fields out of range carry over (13 months are a year and a month, day 0 is the day before the 1st).
//            The result is invalid when it, or the same time with its seconds held to 0-59, falls outside gmtime's
//            range. Anything but an array raises `mktime requires array inputs`, an element that is no number
//            `mktime requires parsed datetime inputs`, an invalid result or -1 `invalid gmtime representation`, and
//            -2 `mktime not supported on this platform`.

import { JqError } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

const INT_MAX = 2147483647;
const INT_MIN = -2147483648;

/** A double cut to a 32-bit int: saturating at the bounds, toward zero, NaN as the lowest int. */
function toInt(d) {
  if (Number.isNaN(d) || d < INT_MIN) return INT_MIN;
  return d > INT_MAX ? INT_MAX : Math.trunc(d);
}

const floorDiv = (a, b) => Math.floor(a / b);
const isLeap = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const yearLength = (year) => (isLeap(year) ? 366 : 365);
const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const monthLength = (year, mon) => MONTH_LENGTHS[mon] + (mon === 1 && isLeap(year) ? 1 : 0);

// Days from 0001-01-01 to January 1st of `year` (any integer year).
function daysBeforeYear(year) {
  const y = year - 1;
  return 365 * y + floorDiv(y, 4) - floorDiv(y, 100) + floorDiv(y, 400);
}

const EPOCH_DAYS = daysBeforeYear(1970);

// Days from the epoch to day `mday` (any integer) of month `mon` (0-11) of `year`.
function epochDays(year, mon, mday) {
  let days = daysBeforeYear(year) - EPOCH_DAYS + mday - 1;
  for (let m = 0; m < mon; m += 1) days += monthLength(year, m);
  return days;
}

/** The exact second (a BigInt) the int fields name, whole years of months carried first, with `sec` seconds. */
function secondsOf(tm, sec) {
  const years = floorDiv(tm.mon, 12);
  const days = epochDays(tm.year + 1900 + years, tm.mon - 12 * years, tm.mday);
  return BigInt(days) * 86400n + BigInt(tm.hour) * 3600n + BigInt(tm.min) * 60n + BigInt(sec);
}

// The seconds gmtime can break down: the years whose value less 1900 fits a 32-bit int.
const FIRST = secondsOf({ year: INT_MIN, mon: 0, mday: 1, hour: 0, min: 0 }, 0);
const LAST = secondsOf({ year: INT_MAX, mon: 11, mday: 31, hour: 23, min: 59 }, 59);
const representable = (t) => t >= FIRST && t <= LAST;

/** The second of the fields, or null when it (or it with the seconds held to 0-59) is not representable. */
function timegm(tm) {
  const t = secondsOf(tm, tm.sec);
  const held = secondsOf(tm, Math.min(Math.max(tm.sec, 0), 59));
  return representable(held) && representable(t) ? t : null;
}

const FIELDS = ['year', 'mon', 'mday', 'hour', 'min', 'sec', 'wday', 'yday'];

/** The int fields of a broken-down time, or null when one of its first 8 elements is no number. */
function fieldsOf(array) {
  const tm = { year: 0, mon: 0, mday: 0, hour: 0, min: 0, sec: 0, wday: 0, yday: 0 };
  for (let i = 0; i < Math.min(array.length, FIELDS.length); i += 1) {
    const d = array[i];
    if (typeof d !== 'number') return null;
    tm[FIELDS[i]] = toInt(i === 0 ? d - 1900 : d);
  }
  return tm;
}

function mktime(input) {
  if (!Array.isArray(input)) throw new JqError('mktime requires array inputs');
  const tm = fieldsOf(input);
  if (tm === null) throw new JqError('mktime requires parsed datetime inputs');
  const t = timegm(tm);
  if (t === null || t === -1n) throw new JqError('invalid gmtime representation');
  if (t === -2n) throw new JqError('mktime not supported on this platform');
  return Number(t);
}

const CYCLE_DAYS = 146097; // any 400 Gregorian years

// The date `days` after 1970-01-01: whole 400-year cycles first, then years and months one at a time.
function dateOf(days) {
  const cycles = floorDiv(days, CYCLE_DAYS);
  let rest = days - cycles * CYCLE_DAYS;
  let year = 1970 + 400 * cycles;
  while (rest >= yearLength(year)) {
    rest -= yearLength(year);
    year += 1;
  }
  const yday = rest;
  let mon = 0;
  while (rest >= monthLength(year, mon)) {
    rest -= monthLength(year, mon);
    mon += 1;
  }
  return { year, mon, mday: rest + 1, yday, wday: (((days + 4) % 7) + 7) % 7 };
}

function gmtime(input) {
  if (typeof input !== 'number') throw new JqError('gmtime() requires numeric inputs');
  const whole = Math.trunc(input);
  if (!Number.isFinite(whole) || Math.abs(whole) >= 2 ** 63 || !representable(BigInt(whole))) {
    throw new JqError('error converting number of seconds since epoch to datetime');
  }
  const t = BigInt(whole);
  const day = t >= 0n ? t / 86400n : -((86399n - t) / 86400n);
  const clock = Number(t - day * 86400n);
  const date = dateOf(Number(day));
  const seconds = (clock % 60) + (input - Math.floor(input));
  return [date.year | 0, date.mon, date.mday, floorDiv(clock, 3600), floorDiv(clock % 3600, 60), seconds, date.wday,
    date.yday];
}

defineBuiltin({ name: 'gmtime', arity: 0, fn: gmtime });
defineBuiltin({ name: 'mktime', arity: 0, fn: mktime });
