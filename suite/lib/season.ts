/** Winter runs from 1 December to 6 January; the rest of the year there is no season. */
export function seasonOn(now: Date): "winter" | null {
  const month = now.getMonth();
  return month === 11 || (month === 0 && now.getDate() <= 6) ? "winter" : null;
}
