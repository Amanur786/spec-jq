// Coefficients are in order of increasing degree.
export function horner(x, coefficients) {
  let value = coefficients.at(-1);
  for (let i = coefficients.length - 2; i >= 0; i--) {
    value = coefficients[i] + x * value;
  }
  return value;
}
