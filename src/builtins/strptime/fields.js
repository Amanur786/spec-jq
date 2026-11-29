// What glibc's strptime makes of the fields it read: the am/pm hour, the century, and the weekday and day of the year
// that a date implies (day_of_the_week, day_of_the_year, the week numbers). Then the fix-ups jq makes on top of it.

// Days before each month, January first: the common year's twelve, then the leap year's, as one flat table.
const MON_YDAY = [
  0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365,
  0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335, 366,
];
const LEAP_ROW = 13;
const JQ_MON_YDAY = MON_YDAY.slice(0, 12);

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function monthInRange(tm) {
  return tm.mon >= 0 && tm.mon <= 11;
}

function applyCentury(st) {
  if (st.century === -1) return;
  const { tm } = st;
  tm.tmYear = st.wantCentury ? (tm.tmYear % 100) + (st.century - 19) * 100 : (st.century - 19) * 100;
}

// The number of months whose first day is not after the day of the year, in the given year's row.
function monthsPassed(yday, row) {
  let count = 0;
  while (MON_YDAY[row + count] <= yday) count++;
  return count;
}

// The month and the day of the month that a day of the year names, for whichever of them strptime did not read.
function setMonthAndDay(st) {
  const { tm } = st;
  const row = isLeapYear(1900 + tm.tmYear) ? LEAP_ROW : 0;
  const passed = monthsPassed(tm.yday, row);
  if (!st.haveMon) tm.mon = passed - 1;
  if (!st.haveMday) tm.mday = tm.yday - MON_YDAY[row + passed - 1] + 1;
}

function dayOfTheWeek(tm) {
  const correctedYear = 1900 + tm.tmYear - (tm.mon < 2 ? 1 : 0);
  const quarters = Math.trunc(correctedYear / 4);
  const centuries = Math.trunc(quarters / 25);
  const days = -473 + 365 * (tm.tmYear - 70) + quarters - centuries + (quarters % 25 < 0 ? 1 : 0)
    + Math.trunc(centuries / 4) + MON_YDAY[tm.mon] + tm.mday - 1;
  tm.wday = ((days % 7) + 7) % 7;
}

function dayOfTheYear(tm) {
  const row = isLeapYear(1900 + tm.tmYear) ? LEAP_ROW : 0;
  return MON_YDAY[row + tm.mon] + tm.mday - 1;
}

// The day of the week and of the year from the week number (%U or %W), with the weekday read by %a, %u or %w.
function weekNumbered(st) {
  const { tm } = st;
  const savedWday = tm.wday;
  const savedMday = tm.mday;
  const savedMon = tm.mon;
  const weekOffset = st.haveUweek ? 0 : 1;
  tm.mday = 1;
  tm.mon = 0;
  dayOfTheWeek(tm);
  if (st.haveMday) tm.mday = savedMday;
  if (st.haveMon) tm.mon = savedMon;
  if (!st.haveYday) {
    tm.yday = (7 - (tm.wday - weekOffset)) % 7 + (st.weekNo - 1) * 7 + ((savedWday - weekOffset + 7) % 7);
  }
  if (!st.haveMday || !st.haveMon) setMonthAndDay(st);
  tm.wday = savedWday;
}

// glibc's own post-processing of the fields, after the walk.
export function finishFields(st) {
  const { tm } = st;
  if (st.haveI && st.isPm) tm.hour += 12;
  applyCentury(st);
  if (st.wantXday && !st.haveWday) {
    if (!(st.haveMon && st.haveMday) && st.haveYday) {
      setMonthAndDay(st);
      st.haveMon = true;
      st.haveMday = true;
    }
    if (st.haveMon || monthInRange(tm)) dayOfTheWeek(tm);
  }
  if (st.wantXday && !st.haveYday && (st.haveMon || monthInRange(tm))) tm.yday = dayOfTheYear(tm);
  if ((st.haveUweek || st.haveWweek) && st.haveWday) weekNumbered(st);
  return tm;
}

// jq's weekday of a month and day (its Gauss formula), used where the fields still hold strptime's sentinel.
function gaussWeekday(tm) {
  const century = Math.trunc((1900 + tm.tmYear) / 100);
  let year = (1900 + tm.tmYear) % 100;
  if (tm.mon < 2) year -= 1;
  let shiftedMonth = tm.mon - 1;
  if (shiftedMonth < 1) shiftedMonth += 12;
  const weekday = (tm.mday + Math.floor(2.6 * shiftedMonth - 0.2) + year + Math.floor(year / 4) + Math.floor(century / 4) - 2 * century) % 7;
  return weekday < 0 ? weekday + 7 : weekday;
}

// jq's day of the year of a month and day.
function jqYearDay(tm) {
  const leapDay = tm.mon > 1 && isLeapYear(1900 + tm.tmYear) ? 1 : 0;
  const month = Math.abs(tm.mon) % 12;
  return JQ_MON_YDAY[month] + leapDay + tm.mday - 1;
}

// jq's fix-ups: a weekday or day of the year that strptime left at its sentinel is worked out from the date.
export function applyJqFixups(tm) {
  if (tm.wday === 8 && tm.mday !== 0 && monthInRange(tm)) tm.wday = gaussWeekday(tm);
  if (tm.yday === 367 && tm.mday !== 0 && monthInRange(tm)) tm.yday = jqYearDay(tm);
}
