/** Compare INR amounts in paise, rejecting malformed or fractional-paise values. */
export function matchesPayUAmount(raw: unknown, expected: unknown, quotedSubunits?: number | null): boolean {
  const text = String(raw ?? '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return false;
  const paid = Number(text);
  const quote = Number(expected);
  const paidSubunits = Math.round(paid * 100);
  const expectedSubunits = Math.round(quote * 100);
  return Number.isFinite(quote) && quote > 0 && Number.isSafeInteger(paidSubunits) &&
    /^\d+(?:\.\d{1,2})?$/.test(String(quote)) && Number.isSafeInteger(expectedSubunits) &&
    expectedSubunits > 0 && paidSubunits === expectedSubunits &&
    (quotedSubunits == null || quotedSubunits === expectedSubunits);
}
