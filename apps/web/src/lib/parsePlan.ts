/*
 * Turns one typed line into blocks, so a day can be planned as fast as you can say it:
 *   "Maths 60, Physics 1h 30, Gym 6pm 45m"  →  three blocks, the last one fixed to 18:00.
 * Pieces are separated by commas, semicolons or new lines. Without a length, a block gets 30 minutes.
 */
export interface PlannedLine {
  title: string;
  plannedMin: number;
  /** "HH:mm" when a clock time was typed. */
  fixedStart: string | null;
}

export const DEFAULT_MIN = 30;

/** "Chapter 5" and "Class 10" are names, not lengths. */
const COUNTED =
  /\b(chapters?|ch|class|std|grade|units?|parts?|lessons?|modules?|sets?|papers?|sections?|pages?|pg|questions?|q|levels?|days?|weeks?|no|number|ex|exercise|topics?|tests?|mocks?)\.?$/i;

const hhmm = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const cut = (s: string, m: RegExpMatchArray) =>
  `${s.slice(0, m.index)} ${s.slice(m.index! + m[0].length)}`.replace(/\s+/g, ' ').trim();

function parseOne(raw: string): PlannedLine | null {
  let s = raw.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  let fixedStart: string | null = null;
  let min: number | null = null;

  const ampm = s.match(/(?:\bat\s+)?\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  const clock24 = s.match(/(?:\bat\s+)?\b(\d{1,2}):(\d{2})\b/i);
  if (ampm && +ampm[1]! >= 1 && +ampm[1]! <= 12 && +(ampm[2] ?? 0) < 60) {
    fixedStart = hhmm((+ampm[1]! % 12) + (/pm/i.test(ampm[3]!) ? 12 : 0), +(ampm[2] ?? 0));
    s = cut(s, ampm);
  } else if (clock24 && +clock24[1]! < 24 && +clock24[2]! < 60) {
    fixedStart = hhmm(+clock24[1]!, +clock24[2]!);
    s = cut(s, clock24);
  }

  const hours = s.match(
    /\b(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?)\b\s*(?:(\d{1,2})\s*(?:m|mins?|minutes?)?\b)?/i,
  );
  const minutes = s.match(/\b(\d{1,4})\s*(?:m|mins?|minutes?)\b/i);
  const bare = s.match(/\s(\d{2,3})$/);
  if (hours) {
    min = Math.round(+hours[1]! * 60) + +(hours[2] ?? 0);
    s = cut(s, hours);
  } else if (minutes) {
    min = +minutes[1]!;
    s = cut(s, minutes);
  } else if (bare && +bare[1]! % 5 === 0 && !COUNTED.test(s.slice(0, bare.index))) {
    min = +bare[1]!;
    s = cut(s, bare);
  }

  const title = s.replace(/^[\s\-–:.]+|[\s\-–:.]+$/g, '').slice(0, 120);
  if (!title) return null;
  return { title, plannedMin: Math.min(1440, Math.max(1, min ?? DEFAULT_MIN)), fixedStart };
}

export const parsePlan = (text: string): PlannedLine[] =>
  text
    .split(/[,;\n]+/)
    .map(parseOne)
    .filter((x): x is PlannedLine => x !== null);
