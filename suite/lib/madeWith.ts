/** The line printed at the foot of every PDF: where it came from, so whoever holds the paper can find it. */
export function madeWith(): string {
  return `Made with Knotwork, ${window.location.host}, ${new Date().toLocaleDateString()}`;
}
