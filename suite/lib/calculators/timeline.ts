/**
 * The public timeline template: the usual run of a wedding day, timed from when
 * the ceremony starts. Only what falls before midnight, so every moment is a
 * clock time on the day itself.
 */
export interface DayChoices {
  /** HH:MM, 24-hour. */
  ceremony: string;
  /** The ceremony is somewhere else, so everyone travels to the reception. */
  travel: boolean;
}

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const LAST = 23 * 60 + 59;

const at = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export function dayTemplate({ ceremony, travel }: DayChoices): Array<[time: string, what: string]> {
  const clock = CLOCK.exec(ceremony);
  if (!clock) throw new Error(`Not a 24-hour time: ${ceremony}`);
  const start = Number(clock[1]) * 60 + Number(clock[2]);
  const away = travel ? 30 : 0;
  const moments: Array<[number, string]> = [
    [start - 180, "Getting ready"],
    [start - 30, "Guests arrive"],
    [start, "Ceremony"],
    ...(travel ? ([[start + 30, "Travel to the reception"]] as Array<[number, string]>) : []),
    [start + 30 + away, "Drinks reception"],
    [start + 45 + away, "Family photos"],
    [start + 120 + away, "Guests take their seats"],
    [start + 135 + away, "Dinner"],
    [start + 225 + away, "Speeches"],
    [start + 285 + away, "Cake cutting"],
    [start + 300 + away, "First dance"],
    [start + 305 + away, "Evening party"],
    [Math.max(start + 420 + away, 23 * 60 + 30), "Last dance"],
  ];
  return moments.filter(([minutes]) => minutes >= 0 && minutes <= LAST).map(([minutes, what]) => [at(minutes), what]);
}
