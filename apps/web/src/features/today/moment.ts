import type { BlockDto, BlockTiming } from '@lockin/shared';

/*
 * What the day looks like from right now. The score always comes from the shared rules (schedule and
 * dayTotals); this file only decides what to show and offer. The idea: a block you gave a clock time stays
 * there, every other open block moves along with the clock, so a slow morning never makes the plan stale.
 */

/** Where a block sits on the day, in minutes after midnight. */
export interface Slot {
  start: number;
  end: number;
  /** Free minutes since the block before it (negative = they overlap). */
  gap: number;
  /** False when the clock time would be a guess: ticked off by hand, without a start. */
  timed: boolean;
}

/** An open block without a clock time. It can be done whenever its turn comes. */
export const isFlexible = (b: BlockDto) => b.status === 'pending' && !b.fixedStart && !b.startedAt;

const nextFive = (min: number) => Math.ceil(min / 5) * 5;

/** `nowMin` is null for any day that isn't today: then the plan is shown as it was made. */
export function slotsOf(
  blocks: readonly BlockDto[],
  timings: readonly BlockTiming[],
  nowMin: number | null,
): Slot[] {
  let prev: number | null = null;
  return blocks.map((b, i) => {
    const t = timings[i]!;
    const start: number =
      nowMin != null && isFlexible(b) ? Math.max(prev ?? t.start, nextFive(nowMin)) : t.start;
    const slot = {
      start,
      end: start + t.dur,
      gap: prev == null ? 0 : start - prev,
      timed: b.status === 'pending' || !!b.fixedStart || !!b.startedAt,
    };
    prev = slot.end;
    return slot;
  });
}

/** The block the big button is about. */
export interface Moment {
  /** now: its clock time is running. ready: any time is fine. next: later today. late: its time has passed. */
  kind: 'now' | 'ready' | 'next' | 'late';
  index: number;
  block: BlockDto;
  slot: Slot;
}

/** What to do right now: the block whose time is running, else the first one that can start, else the next. */
export function momentOf(
  blocks: readonly BlockDto[],
  slots: readonly Slot[],
  nowMin: number | null,
): Moment | null {
  if (nowMin == null) return null;
  const find = (kind: Moment['kind'], ok: (b: BlockDto, s: Slot) => boolean): Moment | null => {
    const index = blocks.findIndex((b, i) => b.status === 'pending' && ok(b, slots[i]!));
    return index < 0 ? null : { kind, index, block: blocks[index]!, slot: slots[index]! };
  };
  return (
    find('now', (b, s) => !isFlexible(b) && s.start <= nowMin && nowMin < s.end) ??
    find('ready', (b, s) => isFlexible(b) && s.start <= nextFive(nowMin)) ??
    find('next', (_, s) => s.start > nowMin) ??
    find('late', () => true)
  );
}

/**
 * Blocks waiting for "did you do it?". Today those are the ones whose clock time is over; on an earlier
 * day (`nowMin` null) every block left open.
 */
export const unanswered = (blocks: readonly BlockDto[], slots: readonly Slot[], nowMin: number | null) =>
  blocks.filter(
    (b, i) => b.status === 'pending' && (nowMin == null || (!isFlexible(b) && slots[i]!.end <= nowMin)),
  );

/** Where a new block with a clock time belongs: before the first one that is later or can wait. */
export function indexFor(
  blocks: readonly BlockDto[],
  slots: readonly Slot[],
  startMin: number,
): number | undefined {
  const i = blocks.findIndex((b, j) => isFlexible(b) || slots[j]!.start > startMin);
  return i < 0 ? undefined : i;
}

/** How many more blocks bring the day up to the line, or null when the rest of the plan can't. */
export function blocksToLine(
  t: { credit: number; missed: number; total: number },
  open: number,
  line: number,
): number | null {
  for (let n = 0; n <= open; n++)
    if (t.total && Math.round(((t.credit + n - 0.5 * t.missed) / t.total) * 100) >= line) return n;
  return null;
}
