/** Money as couples read it: whole pounds, with pence only where there are some. */
export function pounds(amount: number): string {
  const places = Math.round(amount * 100) % 100 === 0 ? 0 : 2;
  return amount.toLocaleString("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: places, maximumFractionDigits: places });
}
