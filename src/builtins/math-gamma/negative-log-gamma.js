import { log } from './logarithm.js';
import { horner } from './polynomial.js';
import { cosPi, productPair, sinPi } from './precision.js';

// Coefficients and split roots for the negative-axis approximation in glibc 2.39.
// Each pair represents a root of log(|Gamma(x)|), with its binary64 rounding error.
const ROOTS = [
  [-2.4570247382208006, -3.7075610815513266e-17],
  [-2.7476826467274127, 9.055340329338315e-17],
  [-3.14358088834998, -2.1818179852331714e-16],
  [-3.955294284858598, -1.999428391746348e-17],
  [-4.039361839740537, 2.1143995503980602e-16],
  [-4.991544640560048, 1.5174411760571722e-16],
  [-5.0082181683225935, -4.3926353491015815e-17],
  [-5.998607480080875, -3.311862478893795e-16],
  [-6.001385294453155, 6.415847287933042e-17],
  [-6.999801507890638, 1.0550130037400023e-17],
  [-7.000198333407325, 2.504354173632409e-16],
  [-7.999975197095821, -5.261737128572354e-17],
  [-8.000024800270682, -4.354586297860107e-16],
  [-8.999997244250977, -2.2185620509727132e-16],
  [-9.000002755714823, -9.491348611623208e-17],
  [-9.99999972442663, 4.883037618642443e-16],
  [-10.000000275573013, -3.4909708332642057e-16],
  [-10.99999997494789, 1.9843998306985407e-16],
  [-11.000000025052106, -6.850849812286175e-16],
  [-11.999999997912324, -1.0020693920103036e-16],
  [-12.000000002087676, 1.2222548112048185e-16],
  [-12.99999999983941, 6.747262033096337e-16],
  [-13.00000000016059, -6.745919484964342e-16],
  [-13.99999999998853, 8.094860741926607e-16],
  [-14.00000000001147, -8.094853704222662e-16],
  [-14.999999999999236, 8.82932241476868e-16],
  [-15.000000000000764, -8.829322382710274e-16],
  [-15.999999999999952, -1.668613399265054e-16],
  [-16.000000000000046, -1.6094954994609367e-15],
  [-16.999999999999996, -7.412564244549576e-16],
  [-17.000000000000004, 7.412564244550028e-16],
  [-18.0, 1.5619206968586233e-16],
  [-18.0, -1.561920696858622e-16],
  [-19.0, 8.22063524662433e-18],
  [-19.0, -8.22063524662433e-18],
  [-20.0, 4.110317623312165e-19],
  [-20.0, -4.110317623312165e-19],
  [-21.0, 1.9572941063391263e-20],
  [-21.0, -1.9572941063391263e-20],
  [-22.0, 8.896791392450574e-22],
  [-22.0, -8.896791392450574e-22],
  [-23.0, 3.868170170630684e-23],
  [-23.0, -3.868170170630684e-23],
  [-24.0, 1.6117375710961184e-24],
  [-24.0, -1.6117375710961184e-24],
  [-25.0, 6.446950284384474e-26],
  [-25.0, -6.446950284384474e-26],
  [-26.0, 2.4795962632247976e-27],
  [-26.0, -2.4795962632247976e-27],
  [-27.0, 9.183689863795546e-29],
  [-27.0, -9.183689863795546e-29],
  [-28.0, 3.279889237069838e-30],
];

// For x in (-3, -2), approximate (|Gamma(x)| - 1) * (x - pole) / (x - root).
const NEAR_FIRST_POLES = [
  [
    -1.044704781216989, -0.7782305330904057, -0.12024314713662344,
    -0.8886202355427312, -0.0634284310181484, -0.9176282204872979,
    0.03785861085708515, -0.9341733618747365, 0.1520007117912068,
    -0.9697252578163962, 0.2788205613765887,
  ],
  [
    -0.9475560525532617, -0.7904814408001736, 0.2257366771626494,
    -1.0103405242276635, 0.5895033531088183, -1.3027831864606605,
    1.1095669683297373, -1.7877052471853463, 1.8431672522093314,
    -2.5702507974153646, 2.96272465324091, -3.881766977228748,
  ],
  [
    -0.8430565186694192, -0.9007307074535097, 0.6907850597415766,
    -1.5714574536637218, 1.830491229184273, -3.033580501343015,
    4.126868004210013, -6.226302470384837, 8.886294054752328,
    -13.053005331565737, 18.88301757578076, -28.307470864453226,
    41.414460300822604,
  ],
  [
    -0.7160435758996516, -1.1660574285890255, 1.5312814420426584,
    -3.1959170708555393, 5.342476029602517, -9.760480704063543,
    17.17216724690779, -30.661346099348908, 54.41945910419376,
    -96.81174791840648, 171.93252618616302, -305.5345717488169,
    567.9666269469928, -1021.9400375390136,
  ],
  [
    -0.23852637693191414, 1.8020856790170219, 3.506275674054837,
    6.5196196839645, 11.75663604365609, 21.040338743111032,
    37.47998021215248, 66.69270764646357, 118.5969214540074,
    210.87032902786933, 374.60019140329274, 664.9256300730046,
    1237.1418040297096, 2281.3857338180756,
  ],
  [
    -0.41939003261259933, 1.1595155903726009, 1.8570110606166135,
    2.8831644988756584, 4.2695476278469915, 6.292870578714175,
    9.178552045830783, 13.385745422880152, 19.476442300735183,
    28.33631449884831, 41.203812298055986, 61.61278288501628,
    90.72645743800207,
  ],
  [
    -0.5400649246179795, 0.8033521909763831, 1.079905352604728,
    1.4614073971249786, 1.8221702551313768, 2.306106582214321,
    2.8338217338082505, 3.5198542506181716, 4.3206153590673,
    5.335365175493835, 6.675528681738811, 8.282177097586464,
  ],
  [
    -0.626080894817651, 0.5900197543087655, 0.6661716257481942,
    0.8240481145327041, 0.861963874099599, 0.988046418719251,
    1.0183290454104954, 1.1355790463453328, 1.1731378031024609,
    1.291562533161419, 1.3603386607285806, 1.4923120245250903,
  ],
];

// Bernoulli coefficients in the Stirling expansion of log Gamma.
const STIRLING = [
  0.08333333333333333, -0.002777777777777778, 0.0007936507936507937,
  -0.0005952380952380953, 0.0008417508417508417, -0.0019175269175269176,
  0.00641025641025641, -0.029550653594771242, 0.17964437236883057,
  -1.3924322169059011, 13.402864044168393, -156.84828462600203,
];

const E_TAIL = 1.4456468917292502e-16;

function logSineRatio(distance, rootDistance, rootOffset) {
  if (rootDistance < 0.5 * distance) return log(sinPi(rootDistance) / sinPi(distance));
  const sine = sinPi(0.5 * rootOffset);
  const cosine = cosPi(0.5 * rootOffset);
  const cotangent = cosPi(distance) / sinPi(distance);
  return Math.log1p(2 * sine * (-sine + cosine * cotangent));
}

function recurrenceProductMinusOne(delta, x, offset, count) {
  let result = 0;
  let tail = 0;
  for (let i = 0; i < count; i++) {
    const factor = x + i;
    const quotient = delta / factor;
    const [product, productTail] = productPair(quotient, factor);
    const correction = (delta - product - productTail) / factor - delta * offset / (factor * factor);
    const [cross, crossTail] = productPair(result, quotient);
    const sum = result + quotient;
    const next = sum + cross;
    const sumTail = (result - sum) + quotient;
    const nextTail = (sum - next) + cross;
    tail += sumTail + nextTail + crossTail + tail * quotient + correction + correction * (result + tail);
    result = next;
  }
  return result + tail;
}

function stirlingDifference(x, root, delta) {
  const invX = 1 / x;
  const invRoot = 1 / root;
  const invX2 = invX * invX;
  const invRoot2 = invRoot * invRoot;
  let difference = -delta / (x * root);
  let term = difference * invX * (invX + invRoot);
  const contributions = [];
  for (const coefficient of STIRLING) {
    contributions.push(coefficient * difference);
    difference = difference * invRoot2 + term;
    term *= invX2;
  }
  let sum = 0;
  for (let i = contributions.length - 1; i >= 0; i--) sum += contributions[i];
  return sum;
}

function logPositiveGammaRatio(x, root, rootTail, delta, shift) {
  const reflected = 1 - x;
  const reflectedTail = -x + (1 - reflected);
  const reflectedRoot = 1 - root;
  const reflectedRootTail = (-root + (1 - reflectedRoot)) - rootTail;
  const y = reflected + shift;
  const yTail = (reflected - (y - shift)) + reflectedTail;
  const yRoot = reflectedRoot + shift;
  const yRootTail = (reflectedRoot - (yRoot - shift)) + reflectedRootTail;

  const recurrence = -Math.log1p(recurrenceProductMinusOne(delta, y - shift, yTail, shift));
  const first = delta * Math.log1p((yRoot - Math.E - E_TAIL + yRootTail) / Math.E);
  const second = (y - 0.5 + yTail) * Math.log1p(delta / y);
  return (first + second + recurrence) + stirlingDifference(y, yRoot, delta);
}

// Reflection near a zero involves two large logarithms that nearly cancel.
// Express both terms as ratios relative to the nearest zero instead.
export function negativeLogGamma(x) {
  const region = Math.floor(-2 * x);
  const pole = -Math.ceil(region / 2);
  const index = region - 4;
  const [root, rootTail] = ROOTS[index];
  const delta = (x - root) - rootTail;
  if (index < 2) {
    const piece = Math.floor(-8 * x) - 16;
    const center = -(33 + 2 * piece) / 16;
    return Math.log1p(horner(x - center, NEAR_FIRST_POLES[piece]) * delta / (x - pole));
  }

  const distance = Math.abs(pole - x);
  const rootDistance = Math.abs(pole - root - rootTail);
  const rootOffset = region % 2 === 0 ? delta : -delta;
  const shift = Math.max(0, Math.floor((7 - index) / 2));
  return logSineRatio(distance, rootDistance, rootOffset) + logPositiveGammaRatio(x, root, rootTail, delta, shift);
}
