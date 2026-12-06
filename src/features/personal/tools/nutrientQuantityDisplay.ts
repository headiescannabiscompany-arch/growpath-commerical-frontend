// Display precision only. Stored mass and spoon back-estimates remain unrounded.
export function recipeNumber(value: number, digits = 1): string {
  if (value === 0) return (0).toFixed(digits);
  return Math.abs(value) < 10 ** -digits
    ? Number(value.toPrecision(2)).toString()
    : value.toFixed(digits);
}
export function signedGap(value: number, digits = 1): string {
  return `${value > 0 ? "+" : ""}${recipeNumber(value, digits)}`;
}
