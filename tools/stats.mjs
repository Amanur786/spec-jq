// The perf verdict's statistics (tools/verify.mjs, design/BENCHMARKS.md): pure arithmetic over whole microseconds,
// no I/O, no dependency. Every figure a verdict weighs is an integer or an exact fraction (BigInt), so the same
// readings give the same verdict on every host and every Node; the few ratios printed for people are floats beside them.
//
//   the control    a heat runs a do-nothing arm (`null`) beside the others: what any run spends starting its pod and
//                  interpreter. Every run counts net of the pooled control, the median of the control's runs
//                  (medianUs), as `cpu_us - control`: never clamped at 0, so one constant comes off every run
//   a timing       timingOf over one arm's net runs: the trimmed mean drops `trim` runs at each end and averages the
//                  h = K - 2 trim left, half-even to the microsecond; the median (the two middle runs' mean, half-even,
//                  on an even count); and Yuen's interval of the trimmed mean, ± t(0.95, h - 1) √d with d the
//                  winsorized sample's K Σw² - (Σw)² over K h (h - 1), the half-width half-even to the microsecond.
//                  On a clock whose tick is coarser than the microsecond the half-width is never under one tick: such
//                  a clock counts in whole ticks, so runs that agree to the tick show none of the up-to-a-tick error
//                  each reading carries
//   a ratio        two timings a and b (a over b: the head's time over the candidate's is the candidate's speed-up),
//                  read back from their published figures alone: each d = (half-width / t(0.95, h - 1))², and
//                  ν = min(h_a, h_b) - 1 (Hsu's conservative degrees of freedom, never past the table's 60). Its
//                  one-sided 95% lower bound is Fieller's: the least θ >= 0 with (a - θ b) <= t(0.95, ν) √(d_a + θ² d_b).
//                  ratioLowVs decides `lower bound >= θ` exactly for a rational θ (that test is decreasing in θ for
//                  a, b >= 0, so the bound passes θ exactly when the difference a - θ b clears t √(d_a + θ² d_b));
//                  at θ = 1 it is the one-sided 95% "a is slower than b" of the two trimmed means. A centre under 0
//                  (a run whose own work is inside the control's noise) is weighed as 0: a ratio is not shift-free
//   a tier         k(s) = floor(ln s / ln r) for a speed-up s over the anchor and the design's tier ratio r: tierOfPoint
//                  of a point ratio, tierOfLow of a ratio's lower bound, both exact over the rational r, within
//                  ±TIER_MAX
//   the paired     pairedSlowerOf over one guard family's rounds, each round's head and candidate run of one heat net
//   guard          of that heat's control, pooled over the heats that guard it: per round D = q candidate - p head for
//                  the margin θ = p / q, and Yuen's one-sample test of D's trimmed mean at a one-sided level of the
//                  Bonferroni ladder T_LADDER_MICRO (bonferroniLevel: the largest level at or under the family-wise
//                  alpha over the number of guard tests). A round's drift (the box slower for minutes, every arm alike)
//                  falls out of its D, where an unpaired interval counts it as spread
//   wall over CPU  wallCpuMedian, the median of runs' wall_us / cpu_us as an exact fraction, and fractionAboveVs, a
//                  fraction above θ times another, exactly

/** One-sided 95% (two-sided 90%) Student t quantiles in 10^-6, by degrees of freedom 1..60: each correctly rounded. */
export const T95_MICRO = Object.freeze({
  1: 6_313_752n, 2: 2_919_986n, 3: 2_353_363n, 4: 2_131_847n, 5: 2_015_048n, 6: 1_943_180n, 7: 1_894_579n, 8: 1_859_548n,
  9: 1_833_113n, 10: 1_812_461n, 11: 1_795_885n, 12: 1_782_288n, 13: 1_770_933n, 14: 1_761_310n, 15: 1_753_050n,
  16: 1_745_884n, 17: 1_739_607n, 18: 1_734_064n, 19: 1_729_133n, 20: 1_724_718n, 21: 1_720_743n, 22: 1_717_144n,
  23: 1_713_872n, 24: 1_710_882n, 25: 1_708_141n, 26: 1_705_618n, 27: 1_703_288n, 28: 1_701_131n, 29: 1_699_127n,
  30: 1_697_261n, 31: 1_695_519n, 32: 1_693_889n, 33: 1_692_360n, 34: 1_690_924n, 35: 1_689_572n, 36: 1_688_298n,
  37: 1_687_094n, 38: 1_685_954n, 39: 1_684_875n, 40: 1_683_851n, 41: 1_682_878n, 42: 1_681_952n, 43: 1_681_071n,
  44: 1_680_230n, 45: 1_679_427n, 46: 1_678_660n, 47: 1_677_927n, 48: 1_677_224n, 49: 1_676_551n, 50: 1_675_905n,
  51: 1_675_285n, 52: 1_674_689n, 53: 1_674_116n, 54: 1_673_565n, 55: 1_673_034n, 56: 1_672_522n, 57: 1_672_029n,
  58: 1_671_553n, 59: 1_671_093n, 60: 1_670_649n,
});
/** The last degrees of freedom T95_MICRO lists. */
export const T_MAX_DF = 60;
/** The normal quantile at 0.95 in 10^-6: a single timing's t past T_MAX_DF degrees of freedom. */
export const Z95_MICRO = 1_644_854n;
/** The tiers a tier function counts, either way from the anchor (1.25^64 is a speed-up past a million). */
export const TIER_MAX = 64;
/**
 * The Bonferroni ladder (the header's paired guard): each one-sided level a guard test may run at, largest first, its
 * Student t quantiles t(1 - level, df) in 10^-6 by degrees of freedom 1..T_MAX_DF and its normal quantile past them,
 * each correctly rounded. 0.05 is T95_MICRO and Z95_MICRO.
 */
export const T_LADDER_MICRO = Object.freeze({
  '0.05': Object.freeze({ z: Z95_MICRO, t: T95_MICRO }),
  '0.025': Object.freeze({
    z: 1_959_964n,
    t: Object.freeze({ 1: 12_706_205n, 2: 4_302_653n, 3: 3_182_446n, 4: 2_776_445n, 5: 2_570_582n, 6: 2_446_912n,
      7: 2_364_624n, 8: 2_306_004n, 9: 2_262_157n, 10: 2_228_139n, 11: 2_200_985n, 12: 2_178_813n, 13: 2_160_369n,
      14: 2_144_787n, 15: 2_131_450n, 16: 2_119_905n, 17: 2_109_816n, 18: 2_100_922n, 19: 2_093_024n, 20: 2_085_963n,
      21: 2_079_614n, 22: 2_073_873n, 23: 2_068_658n, 24: 2_063_899n, 25: 2_059_539n, 26: 2_055_529n, 27: 2_051_831n,
      28: 2_048_407n, 29: 2_045_230n, 30: 2_042_272n, 31: 2_039_513n, 32: 2_036_933n, 33: 2_034_515n, 34: 2_032_245n,
      35: 2_030_108n, 36: 2_028_094n, 37: 2_026_192n, 38: 2_024_394n, 39: 2_022_691n, 40: 2_021_075n, 41: 2_019_541n,
      42: 2_018_082n, 43: 2_016_692n, 44: 2_015_368n, 45: 2_014_103n, 46: 2_012_896n, 47: 2_011_741n, 48: 2_010_635n,
      49: 2_009_575n, 50: 2_008_559n, 51: 2_007_584n, 52: 2_006_647n, 53: 2_005_746n, 54: 2_004_879n, 55: 2_004_045n,
      56: 2_003_241n, 57: 2_002_465n, 58: 2_001_717n, 59: 2_000_995n, 60: 2_000_298n }),
  }),
  '0.01': Object.freeze({
    z: 2_326_348n,
    t: Object.freeze({ 1: 31_820_516n, 2: 6_964_557n, 3: 4_540_703n, 4: 3_746_947n, 5: 3_364_930n, 6: 3_142_668n,
      7: 2_997_952n, 8: 2_896_459n, 9: 2_821_438n, 10: 2_763_769n, 11: 2_718_079n, 12: 2_680_998n, 13: 2_650_309n,
      14: 2_624_494n, 15: 2_602_480n, 16: 2_583_487n, 17: 2_566_934n, 18: 2_552_380n, 19: 2_539_483n, 20: 2_527_977n,
      21: 2_517_648n, 22: 2_508_325n, 23: 2_499_867n, 24: 2_492_159n, 25: 2_485_107n, 26: 2_478_630n, 27: 2_472_660n,
      28: 2_467_140n, 29: 2_462_021n, 30: 2_457_262n, 31: 2_452_824n, 32: 2_448_678n, 33: 2_444_794n, 34: 2_441_150n,
      35: 2_437_723n, 36: 2_434_494n, 37: 2_431_447n, 38: 2_428_568n, 39: 2_425_841n, 40: 2_423_257n, 41: 2_420_803n,
      42: 2_418_470n, 43: 2_416_250n, 44: 2_414_134n, 45: 2_412_116n, 46: 2_410_188n, 47: 2_408_345n, 48: 2_406_581n,
      49: 2_404_892n, 50: 2_403_272n, 51: 2_401_718n, 52: 2_400_225n, 53: 2_398_790n, 54: 2_397_410n, 55: 2_396_081n,
      56: 2_394_801n, 57: 2_393_568n, 58: 2_392_377n, 59: 2_391_229n, 60: 2_390_119n }),
  }),
  '0.005': Object.freeze({
    z: 2_575_829n,
    t: Object.freeze({ 1: 63_656_741n, 2: 9_924_843n, 3: 5_840_909n, 4: 4_604_095n, 5: 4_032_143n, 6: 3_707_428n,
      7: 3_499_483n, 8: 3_355_387n, 9: 3_249_836n, 10: 3_169_273n, 11: 3_105_807n, 12: 3_054_540n, 13: 3_012_276n,
      14: 2_976_843n, 15: 2_946_713n, 16: 2_920_782n, 17: 2_898_231n, 18: 2_878_440n, 19: 2_860_935n, 20: 2_845_340n,
      21: 2_831_360n, 22: 2_818_756n, 23: 2_807_336n, 24: 2_796_940n, 25: 2_787_436n, 26: 2_778_715n, 27: 2_770_683n,
      28: 2_763_262n, 29: 2_756_386n, 30: 2_749_996n, 31: 2_744_042n, 32: 2_738_481n, 33: 2_733_277n, 34: 2_728_394n,
      35: 2_723_806n, 36: 2_719_485n, 37: 2_715_409n, 38: 2_711_558n, 39: 2_707_913n, 40: 2_704_459n, 41: 2_701_181n,
      42: 2_698_066n, 43: 2_695_102n, 44: 2_692_278n, 45: 2_689_585n, 46: 2_687_013n, 47: 2_684_556n, 48: 2_682_204n,
      49: 2_679_952n, 50: 2_677_793n, 51: 2_675_722n, 52: 2_673_734n, 53: 2_671_823n, 54: 2_669_985n, 55: 2_668_216n,
      56: 2_666_512n, 57: 2_664_870n, 58: 2_663_287n, 59: 2_661_759n, 60: 2_660_283n }),
  }),
  '0.0025': Object.freeze({
    z: 2_807_034n,
    t: Object.freeze({ 1: 127_321_336n, 2: 14_089_047n, 3: 7_453_319n, 4: 5_597_568n, 5: 4_773_341n, 6: 4_316_827n,
      7: 4_029_337n, 8: 3_832_519n, 9: 3_689_662n, 10: 3_581_406n, 11: 3_496_614n, 12: 3_428_444n, 13: 3_372_468n,
      14: 3_325_696n, 15: 3_286_039n, 16: 3_251_993n, 17: 3_222_450n, 18: 3_196_574n, 19: 3_173_725n, 20: 3_153_401n,
      21: 3_135_206n, 22: 3_118_824n, 23: 3_103_997n, 24: 3_090_514n, 25: 3_078_199n, 26: 3_066_909n, 27: 3_056_520n,
      28: 3_046_929n, 29: 3_038_047n, 30: 3_029_798n, 31: 3_022_118n, 32: 3_014_949n, 33: 3_008_242n, 34: 3_001_954n,
      35: 2_996_047n, 36: 2_990_487n, 37: 2_985_244n, 38: 2_980_293n, 39: 2_975_609n, 40: 2_971_171n, 41: 2_966_961n,
      42: 2_962_962n, 43: 2_959_157n, 44: 2_955_534n, 45: 2_952_079n, 46: 2_948_781n, 47: 2_945_630n, 48: 2_942_616n,
      49: 2_939_730n, 50: 2_936_964n, 51: 2_934_311n, 52: 2_931_765n, 53: 2_929_318n, 54: 2_926_965n, 55: 2_924_701n,
      56: 2_922_521n, 57: 2_920_420n, 58: 2_918_394n, 59: 2_916_440n, 60: 2_914_553n }),
  }),
  '0.001': Object.freeze({
    z: 3_090_232n,
    t: Object.freeze({ 1: 318_308_839n, 2: 22_327_125n, 3: 10_214_532n, 4: 7_173_182n, 5: 5_893_430n, 6: 5_207_626n,
      7: 4_785_290n, 8: 4_500_791n, 9: 4_296_806n, 10: 4_143_700n, 11: 4_024_701n, 12: 3_929_633n, 13: 3_851_982n,
      14: 3_787_390n, 15: 3_732_834n, 16: 3_686_155n, 17: 3_645_767n, 18: 3_610_485n, 19: 3_579_400n, 20: 3_551_808n,
      21: 3_527_154n, 22: 3_504_992n, 23: 3_484_964n, 24: 3_466_777n, 25: 3_450_189n, 26: 3_434_997n, 27: 3_421_034n,
      28: 3_408_155n, 29: 3_396_240n, 30: 3_385_185n, 31: 3_374_899n, 32: 3_365_306n, 33: 3_356_337n, 34: 3_347_934n,
      35: 3_340_045n, 36: 3_332_624n, 37: 3_325_631n, 38: 3_319_030n, 39: 3_312_788n, 40: 3_306_878n, 41: 3_301_273n,
      42: 3_295_951n, 43: 3_290_890n, 44: 3_286_072n, 45: 3_281_480n, 46: 3_277_098n, 47: 3_272_912n, 48: 3_268_910n,
      49: 3_265_079n, 50: 3_261_409n, 51: 3_257_890n, 52: 3_254_512n, 53: 3_251_268n, 54: 3_248_149n, 55: 3_245_149n,
      56: 3_242_261n, 57: 3_239_478n, 58: 3_236_795n, 59: 3_234_207n, 60: 3_231_709n }),
  }),
});
/** The ladder's levels, largest first. */
export const T_LADDER_LEVELS = Object.freeze(Object.keys(T_LADDER_MICRO));

const MICRO_SQUARED = 1_000_000_000_000n;
const RATIONAL_RE = /^([0-9]{1,6})(?:\.([0-9]{1,6}))?$/;
const isWholeUs = (v) => Number.isSafeInteger(v);
const big = (x) => BigInt(x);

/** t(0.95, df) in 10^-6: the table through T_MAX_DF, the normal quantile beyond. df a whole number >= 1. */
export function tMicro(df) {
  if (!Number.isSafeInteger(df) || df < 1) throw new RangeError(`${df} degrees of freedom: a whole number, at least 1`);
  return df > T_MAX_DF ? Z95_MICRO : T95_MICRO[df];
}

/** num / den rounded to the nearest whole number, half to even, exactly; den > 0, num of either sign. */
export function divHalfEven(num, den) {
  if (den <= 0n) throw new RangeError('divHalfEven takes den > 0');
  if (num < 0n) return -divHalfEven(-num, den);
  const q = num / den;
  const twice = (num % den) * 2n;
  if (twice > den || (twice === den && q % 2n === 1n)) return q + 1n;
  return q;
}

/** floor(√n) for n >= 0, exactly (Newton's method from above). */
function isqrt(n) {
  if (n < 0n) throw new RangeError(`no square root of ${n}`);
  if (n < 2n) return n;
  let x = 1n << BigInt((n.toString(2).length >> 1) + 1);
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

/** √(num / den) rounded to the nearest whole number, half to even, exactly; num >= 0, den > 0. */
export function sqrtHalfEven(num, den) {
  if (num < 0n || den <= 0n) throw new RangeError('sqrtHalfEven takes num >= 0 and den > 0');
  const q = isqrt(num / den);
  const mid = (2n * q + 1n) * (2n * q + 1n) * den;
  const four = 4n * num;
  if (four > mid || (four === mid && q % 2n === 1n)) return q + 1n;
  return q;
}

const sortedBig = (us) => us.map(big).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/** The median of whole microseconds (the two middle ones' mean, half-even, on an even count). A RangeError on none. */
export function medianUs(us) {
  if (!Array.isArray(us) || us.length === 0) throw new RangeError('the median of no runs');
  for (const x of us) if (!isWholeUs(x)) throw new RangeError(`${x} µs: CPU time is whole microseconds`);
  const xs = sortedBig(us);
  const mid = xs.length >> 1;
  return Number(xs.length % 2 === 1 ? xs[mid] : divHalfEven(xs[mid - 1] + xs[mid], 2n));
}

/** Each run less `controlUs` (the pooled control), below 0 when under it. */
export function netOf(us, controlUs) {
  return us.map((x) => x - controlUs);
}

/**
 * One arm's timing over its net runs (the header's timing): {rounds, kept, trimmed_mean_us, median_us,
 * interval_low_us, interval_high_us, df}, whole microseconds, `df` the degrees of freedom its half-width was taken at.
 * `tickUs` the clock's tick (1: the microsecond). A RangeError when a run is no whole number of microseconds or the
 * trim keeps fewer than two runs.
 */
export function timingOf(netUs, trim, tickUs = 1) {
  if (!Number.isSafeInteger(trim) || trim < 0) throw new RangeError(`trim ${trim}: a whole number of runs`);
  if (!Number.isSafeInteger(tickUs) || tickUs < 1) throw new RangeError(`a clock tick of ${tickUs} µs: a whole number of microseconds, at least 1`);
  if (!Array.isArray(netUs)) throw new RangeError('a timing is over a list of runs');
  for (const x of netUs) if (!isWholeUs(x)) throw new RangeError(`${x} µs: a net CPU time is whole microseconds`);
  const k = netUs.length;
  const h = k - 2 * trim;
  if (h < 2) throw new RangeError(`${k} runs with trim ${trim} keep ${h}: a timing needs at least 2 kept runs`);
  const c = sortedBig(netUs);
  let kept = 0n;
  for (let i = trim; i < k - trim; i++) kept += c[i];
  const centre = divHalfEven(kept, big(h));
  const low = c[trim];
  const high = c[k - trim - 1];
  let sum = big(trim) * (low + high);
  let squares = big(trim) * (low * low + high * high);
  for (let i = trim; i < k - trim; i++) {
    sum += c[i];
    squares += c[i] * c[i];
  }
  const spread = big(k) * squares - sum * sum;
  const df = h - 1;
  const t = tMicro(df);
  let half = sqrtHalfEven(t * t * spread, MICRO_SQUARED * big(k) * big(h) * big(h - 1));
  if (tickUs > 1 && half < big(tickUs)) half = big(tickUs);
  return {
    rounds: k,
    kept: h,
    trimmed_mean_us: Number(centre),
    median_us: medianUs(netUs),
    interval_low_us: Number(centre - half),
    interval_high_us: Number(centre + half),
    df,
  };
}

/** A timing as a ratio reads it back (the header's ratio): its centre (0 when under it), half-width and t, as BigInt. */
function published(t) {
  if (t === null || typeof t !== 'object' || !Number.isSafeInteger(t.kept) || t.kept < 2) throw new RangeError('a ratio weighs two timings of at least 2 kept runs');
  const centre = big(t.trimmed_mean_us);
  const half = big(t.interval_high_us) - centre;
  if (centre - big(t.interval_low_us) !== half || half < 0n) throw new RangeError('a timing whose interval is not centred on its trimmed mean');
  return { centre: centre < 0n ? 0n : centre, half, tq: tMicro(t.kept - 1), kept: t.kept };
}

const tOf = (a, b) => T95_MICRO[Math.min(Math.min(a.kept, b.kept) - 1, T_MAX_DF)];

/**
 * Whether the one-sided 95% lower bound of timing a's over timing b's (the header's ratio) is above (1), at (0) or
 * under (-1) the rational θ = p / q (p, q > 0 BigInt), exactly.
 */
export function ratioLowVs(a, b, { p, q }) {
  if (typeof p !== 'bigint' || typeof q !== 'bigint' || p <= 0n || q <= 0n) throw new RangeError('θ is p / q with p, q > 0');
  const A = published(a);
  const B = published(b);
  const T = tOf(A, B);
  const diff = q * A.centre - p * B.centre;
  // (q a - p b)² tqa² tqb² against T² (q² half_a² tqb² + p² half_b² tqa²): t² d = T² half² / tq², the 10^12 cancelling.
  const right = T * T * (q * q * A.half * A.half * B.tq * B.tq + p * p * B.half * B.half * A.tq * A.tq);
  if (diff < 0n) return -1;
  if (diff === 0n) return right === 0n ? 0 : -1;
  const left = diff * diff * A.tq * A.tq * B.tq * B.tq;
  return left > right ? 1 : left === right ? 0 : -1;
}

const round6 = (x) => Math.round(x * 1e6) / 1e6;

/** a's point ratio over b (their trimmed means, each 0 when under it), to 10^-6; null when b's is 0. For people. */
export function ratioPoint(a, b) {
  const A = published(a);
  const B = published(b);
  return B.centre === 0n ? null : round6(Number(A.centre) / Number(B.centre));
}

/** Fieller's one-sided 95% lower bound of a over b (the header's ratio), to 10^-6; null when it is unbounded. For people. */
export function ratioLow(a, b) {
  const A = published(a);
  const B = published(b);
  const T = Number(tOf(A, B));
  const ca = Number(A.centre);
  const cb = Number(B.centre);
  const da = ((T / Number(A.tq)) * Number(A.half)) ** 2;
  const db = ((T / Number(B.tq)) * Number(B.half)) ** 2;
  if (ca * ca <= da) return 0;
  const den = ca * cb + Math.sqrt(ca * ca * db + cb * cb * da - da * db);
  return den === 0 ? null : round6((ca * ca - da) / den);
}

/** A decimal's exact value {p, q} ('1.10' is 110 / 100), or null when it is off /^[0-9]{1,6}(\.[0-9]{1,6})?$/. */
export function rational(text) {
  const m = typeof text === 'string' ? RATIONAL_RE.exec(text) : null;
  if (m === null) return null;
  const frac = m[2] ?? '';
  return { p: BigInt(m[1] + frac), q: 10n ** BigInt(frac.length) };
}

/** r^k for a rational r and a whole k of either sign. */
function powerOf({ p, q }, k) {
  const n = BigInt(Math.abs(k));
  return k >= 0 ? { p: p ** n, q: q ** n } : { p: q ** n, q: p ** n };
}

function tierWhere(holds) {
  for (let k = TIER_MAX; k >= -TIER_MAX; k--) if (holds(k)) return k;
  return null;
}

/** k of a's point ratio over b (the header's tier) for the tier ratio r = {p, q} (> 1): within ±TIER_MAX, null under it. */
export function tierOfPoint(a, b, r) {
  if (!(r.p > r.q && r.q > 0n)) throw new RangeError('a tier ratio is above 1');
  const A = published(a).centre;
  const B = published(b).centre;
  return tierWhere((k) => {
    const s = powerOf(r, k);
    return A * s.q >= B * s.p;
  });
}

/** k of the lower bound of a's ratio over b (the header's tier) for the tier ratio r: within ±TIER_MAX, null under it. */
export function tierOfLow(a, b, r) {
  if (!(r.p > r.q && r.q > 0n)) throw new RangeError('a tier ratio is above 1');
  return tierWhere((k) => ratioLowVs(a, b, powerOf(r, k)) >= 0);
}

/** t(1 - level, df) in 10^-6 at a level of T_LADDER_LEVELS: its table through T_MAX_DF, its normal quantile beyond. */
export function tMicroAt(level, df) {
  if (!Object.hasOwn(T_LADDER_MICRO, level)) throw new RangeError(`no t table at level ${JSON.stringify(String(level))}`);
  if (!Number.isSafeInteger(df) || df < 1) throw new RangeError(`${df} degrees of freedom: a whole number, at least 1`);
  const row = T_LADDER_MICRO[level];
  return df > T_MAX_DF ? row.z : row.t[df];
}

/**
 * Bonferroni over `m` tests at the family-wise level `alpha` ({p, q}, a rational): the largest level of T_LADDER_LEVELS
 * at or under alpha / m, exactly, or null when none is (or m is no whole number of at least 1).
 */
export function bonferroniLevel(alpha, m) {
  if (!Number.isSafeInteger(m) || m < 1) return null;
  for (const level of T_LADDER_LEVELS) {
    const l = rational(level);
    if (l.p * alpha.q * big(m) <= alpha.p * l.q) return level;
  }
  return null;
}

const sortBig = (xs) => xs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/**
 * The paired guard (the header's): Yuen's one-sample test over `pairs` [{head, candidate}] of net µs, each one round's
 * two runs in one heat (net of that heat's control), of each round's D = q candidate - p head for θ = p / q, at the
 * one-sided `level` of T_LADDER_LEVELS. `slower` is its lower bound above 0, decided exactly: D's trimmed mean (trim
 * `trim`, h = K - 2 trim kept, ν = h - 1) above t(1 - level, ν) √d, d the winsorized K Σw² - (Σw)² over K h (h - 1),
 * and, on a clock coarser than the microsecond, above (1 + θ) ticks (each reading carries up to a tick's error). Answers
 * {pairs, kept, df, t_micro, mean_us, half_us, slowdown, slower}; mean_us and half_us are that trimmed mean of
 * candidate - θ head and its half-width (half-even to the µs), slowdown the candidate's summed net time over the
 * head's to 10^-6 (null when the head's is not above 0): for people. A RangeError when a run is no whole number of µs,
 * the trim keeps fewer than two pairs, or θ or the level is off.
 */
export function pairedSlowerOf(pairs, theta, trim, level, tickUs = 1) {
  const { p, q } = theta ?? {};
  if (typeof p !== 'bigint' || typeof q !== 'bigint' || p <= 0n || q <= 0n) throw new RangeError('θ is p / q with p, q > 0');
  if (!Number.isSafeInteger(trim) || trim < 0) throw new RangeError(`trim ${trim}: a whole number of runs`);
  if (!Number.isSafeInteger(tickUs) || tickUs < 1) throw new RangeError(`a clock tick of ${tickUs} µs: a whole number of microseconds, at least 1`);
  if (!Array.isArray(pairs)) throw new RangeError('a paired test is over a list of pairs');
  for (const x of pairs) if (!isWholeUs(x?.head) || !isWholeUs(x?.candidate)) throw new RangeError('a pair is two whole numbers of net µs');
  const k = pairs.length;
  const h = k - 2 * trim;
  if (h < 2) throw new RangeError(`${k} pairs with trim ${trim} keep ${h}: a paired test needs at least 2 kept pairs`);
  const T = tMicroAt(level, h - 1);
  const d = sortBig(pairs.map((x) => q * big(x.candidate) - p * big(x.head)));
  let kept = 0n;
  let squares = 0n;
  for (let i = trim; i < k - trim; i++) {
    kept += d[i];
    squares += d[i] * d[i];
  }
  const low = d[trim];
  const high = d[k - trim - 1];
  const sum = kept + big(trim) * (low + high);
  squares += big(trim) * (low * low + high * high);
  const K = big(k);
  const H = big(h);
  const spread = K * squares - sum * sum;
  const floorQ = tickUs > 1 ? big(tickUs) * (p + q) : 0n;
  // (kept / h)² > t² spread / (K h (h - 1)), t = T / 10^6, both sides times 10^12 K h² (h - 1) / h.
  const beyondT = kept > 0n && kept * kept * MICRO_SQUARED * K * (H - 1n) > T * T * spread * H;
  const beyondFloor = kept > H * floorQ;
  let halfQ = sqrtHalfEven(T * T * spread, MICRO_SQUARED * K * H * (H - 1n));
  if (halfQ < floorQ) halfQ = floorQ;
  const headSum = pairs.reduce((s, x) => s + x.head, 0);
  const candSum = pairs.reduce((s, x) => s + x.candidate, 0);
  return {
    pairs: k,
    kept: h,
    df: h - 1,
    t_micro: Number(T),
    mean_us: Number(divHalfEven(kept, H * q)),
    half_us: Number(divHalfEven(halfQ, q)),
    slowdown: headSum > 0 ? round6(candSum / headSum) : null,
    slower: beyondT && beyondFloor,
  };
}

/**
 * The median of runs' wall over their CPU (the header's wall over CPU), [{wall_us, cpu_us}] each a whole number of µs,
 * cpu_us above 0, as an exact fraction {p, q} (the two middle ones' mean on an even count). A RangeError on none.
 */
export function wallCpuMedian(runs) {
  if (!Array.isArray(runs) || runs.length === 0) throw new RangeError('the wall over CPU of no runs');
  for (const r of runs) if (!isWholeUs(r?.wall_us) || r.wall_us < 0 || !isWholeUs(r.cpu_us) || r.cpu_us < 1) throw new RangeError('a run of whole µs, its CPU above 0');
  const xs = runs.map((r) => ({ p: big(r.wall_us), q: big(r.cpu_us) })).sort((a, b) => {
    const l = a.p * b.q;
    const r = b.p * a.q;
    return l < r ? -1 : l > r ? 1 : 0;
  });
  const mid = xs.length >> 1;
  if (xs.length % 2 === 1) return xs[mid];
  const a = xs[mid - 1];
  const b = xs[mid];
  return { p: a.p * b.q + b.p * a.q, q: 2n * a.q * b.q };
}

/** Whether the fraction a is above θ times the fraction b ({p, q} each, q > 0), exactly. */
export function fractionAboveVs(a, b, theta) {
  return a.p * b.q * theta.q > theta.p * b.p * a.q;
}

/** A fraction {p, q} as a float to 10^-6. For people. */
export function fractionOf({ p, q }) {
  return round6(Number(p) / Number(q));
}
