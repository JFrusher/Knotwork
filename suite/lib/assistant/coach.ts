/**
 * A speech rehearsed out loud, measured: how long, how fast, and the filler
 * words. Worked out on this device from what the browser heard; nothing is
 * sent unless the person asks Charis for notes.
 */
export interface Coaching {
  seconds: number;
  words: number;
  /** Words a minute. */
  pace: number;
  /** Fillers heard, most first. */
  fillers: Array<[word: string, times: number]>;
  /** What to work on, most important first, in plain words. */
  notes: string[];
}

/** Comfortable speaking pace for a room, in words a minute. */
export const PACE = { slow: 120, fast: 165 } as const;
/** How long most wedding speeches land best, in minutes. */
const LENGTH = { short: 2, long: 6 } as const;

// Longest first, so "you know" is counted before anything inside it.
const FILLERS = ["you know", "sort of", "kind of", "i mean", "basically", "actually", "literally", "um", "uh", "erm", "er", "like"];

export function coach(transcript: string, seconds: number): Coaching {
  const words = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;
  const pace = seconds > 0 ? Math.round((words / seconds) * 60) : 0;
  let rest = ` ${transcript.toLowerCase().replace(/[^\p{L}\p{N}'\s]/gu, " ")} `;
  const fillers: Array<[string, number]> = [];
  for (const filler of FILLERS) {
    const pattern = new RegExp(`\\s${filler}(?=\\s)`, "g");
    const times = rest.match(pattern)?.length ?? 0;
    if (times > 0) fillers.push([filler, times]);
    rest = rest.replace(pattern, " ");
  }
  fillers.sort((a, b) => b[1] - a[1]);

  const minutes = seconds / 60;
  const notes: string[] = [];
  if (words === 0) notes.push("I didn't catch any words. Check the microphone and try again.");
  else {
    if (pace > PACE.fast) notes.push(`${pace} words a minute is quick for a room. Aim for about 140: pause after each laugh line.`);
    if (pace < PACE.slow) notes.push(`${pace} words a minute is unhurried. Lovely for the moving parts; keep the stories moving.`);
    if (minutes > LENGTH.long) notes.push(`At ${clock(seconds)} it runs long. Most wedding speeches land best between 3 and 5 minutes.`);
    if (minutes < LENGTH.short) notes.push(`At ${clock(seconds)} it's short. There's room for one more story if you want it.`);
    const said = fillers.reduce((sum, [, n]) => sum + n, 0);
    if (said >= 3) notes.push(`${said} filler words, mostly “${fillers[0]![0]}”. A breath in their place sounds confident.`);
    if (notes.length === 0) notes.push("Good pace and a good length. Say it like that on the day.");
  }
  return { seconds, words, pace, fillers, notes };
}

/** 2:05. */
export function clock(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** How long a written speech takes to say, at a comfortable pace. */
export const spokenSeconds = (script: string) => Math.round((script.trim().split(/\s+/).filter(Boolean).length / 140) * 60);
