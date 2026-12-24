import { describe, expect, it } from 'vitest';
import {
  blockCredit,
  computeStreak,
  dayTotals,
  freeGaps,
  periodScore,
  schedule,
  scorePct,
  spentMin,
  taskScoreDate,
  type BlockStatus,
  type ScoreBlock,
} from '../src/scoring.js';
// @ts-expect-error plain JS reference implementation
import * as legacy from './legacy-reference.js';

const blk = (p: Partial<ScoreBlock> & { plannedMin: number | null }): ScoreBlock => ({
  status: 'pending',
  ...p,
});

describe('schedule', () => {
  it('chains blocks from the day start', () => {
    const s = schedule([blk({ plannedMin: 60 }), blk({ plannedMin: 30 })], '06:00');
    expect(s.map((x) => [x.planStart, x.start, x.end])).toEqual([
      [360, 360, 420],
      [420, 420, 450],
    ]);
    expect(s[1]!.gap).toBe(0);
  });

  it('uses actual minutes instead of planned for the end time', () => {
    const s = schedule([blk({ plannedMin: 60, actualMin: 45 }), blk({ plannedMin: 30 })], '06:00');
    expect(s[0]!.end).toBe(405);
    expect(s[1]!.planStart).toBe(405);
  });

  it('respects a fixed start and reports the gap before it', () => {
    const s = schedule([blk({ plannedMin: 60 }), blk({ plannedMin: 30, fixedStart: '08:00' })], '06:00');
    expect(s[1]!.planStart).toBe(480);
    expect(s[1]!.gap).toBe(60);
    expect(freeGaps(s)).toBe(60);
  });

  it('negative gap (overlap) is not counted as free time', () => {
    const s = schedule([blk({ plannedMin: 120 }), blk({ plannedMin: 30, fixedStart: '07:00' })], '06:00');
    expect(s[1]!.gap).toBe(-60);
    expect(freeGaps(s)).toBe(0);
  });

  it('a fixed first block ignores the day start', () => {
    expect(schedule([blk({ plannedMin: 30, fixedStart: '09:15' })], '06:00')[0]!.planStart).toBe(555);
  });

  it('handles blocks past midnight (Sleep 23:00 → 06:30)', () => {
    const s = schedule(
      [
        blk({ plannedMin: 60, fixedStart: '22:00' }),
        blk({ plannedMin: 450, fixedStart: '23:00' }),
        blk({ plannedMin: 30, fixedStart: '06:30' }),
      ],
      '06:00',
    );
    expect(s[1]!.planStart).toBe(23 * 60);
    expect(s[1]!.end).toBe(23 * 60 + 450); // 06:30 next day
    expect(s[2]!.planStart).toBe(24 * 60 + 390); // 06:30 tomorrow, not this morning
    expect(s[2]!.gap).toBe(0);
  });

  it('startedAt after midnight is placed on the right side of the clock', () => {
    const s = schedule([
      blk({ plannedMin: 60, fixedStart: '23:30', startedAt: '00:10', status: 'done', actualMin: 60 }),
    ]);
    expect(s[0]!.start).toBe(24 * 60 + 10);
    expect(s[0]!.late).toBe(40);
  });

  it('startedAt late in the evening for an early-morning plan wraps backwards', () => {
    const s = schedule([blk({ plannedMin: 30, fixedStart: '00:30', startedAt: '23:50' })]);
    expect(s[0]!.start).toBe(-10);
    expect(s[0]!.late).toBe(0); // started early
  });

  it('falls back to 06:00 when the day start is invalid, and treats empty planned as 0', () => {
    const s = schedule([blk({ plannedMin: null })], 'bad');
    expect(s[0]!.planStart).toBe(360);
    expect(s[0]!.dur).toBe(0);
    expect(schedule([blk({ plannedMin: 10 })])[0]!.planStart).toBe(360);
  });

  it('treats NaN like empty', () => {
    expect(schedule([blk({ plannedMin: Number.NaN })])[0]!.dur).toBe(0);
  });
});

describe('per-block credit, saved and lost', () => {
  const one = (b: ScoreBlock) => schedule([b], '06:00')[0]!;

  it('done on time = full credit; finishing early counts as saved', () => {
    const t = one(blk({ plannedMin: 60, actualMin: 50, status: 'done' }));
    expect(t.credit).toBe(1);
    expect(t.saved).toBe(10);
    expect(t.lost).toBe(0);
  });

  it('done without actual minutes = full credit, saved unknown', () => {
    const t = one(blk({ plannedMin: 60, status: 'done' }));
    expect(t.credit).toBe(1);
    expect(t.saved).toBeNull();
  });

  it('late start that is covered by finishing early is lost, never saved', () => {
    // planned 06:00–07:00, started 06:10, took 50 min → 10 late minutes ate into the block
    const t = one(
      blk({ plannedMin: 60, actualMin: 50, fixedStart: '06:00', startedAt: '06:10', status: 'done' }),
    );
    expect(t.late).toBe(10);
    expect(t.lateLost).toBe(10);
    expect(t.credit).toBeCloseTo(50 / 60);
    expect(t.saved).toBe(0);
    expect(t.lost).toBe(10);
  });

  it('late start but full duration worked = no loss (the time was made up)', () => {
    const t = one(
      blk({ plannedMin: 60, actualMin: 60, fixedStart: '06:00', startedAt: '06:20', status: 'done' }),
    );
    expect(t.late).toBe(20);
    expect(t.lateLost).toBe(0);
    expect(t.credit).toBe(1);
  });

  it('a block without a clock time is never late, however long after the day start it begins', () => {
    const t = one(blk({ plannedMin: 45, actualMin: 30, startedAt: '19:30', status: 'done' }));
    expect(t).toMatchObject({ start: 19 * 60 + 30, end: 20 * 60, late: 0, credit: 1, saved: 15, lost: 0 });
  });

  it('overrunning a block gives negative saved', () => {
    expect(one(blk({ plannedMin: 60, actualMin: 75, status: 'done' })).saved).toBe(-15);
  });

  it('partial = actual / planned, capped at 1; 0.5 when actual is empty', () => {
    expect(one(blk({ plannedMin: 60, actualMin: 30, status: 'partial' })).credit).toBe(0.5);
    expect(one(blk({ plannedMin: 60, actualMin: 45, status: 'partial' })).lost).toBe(15);
    expect(one(blk({ plannedMin: 60, actualMin: 90, status: 'partial' })).credit).toBe(1);
    const empty = one(blk({ plannedMin: 60, status: 'partial' }));
    expect(empty.credit).toBe(0.5);
    expect(empty.lost).toBe(30);
    expect(one(blk({ plannedMin: null, status: 'partial' })).lost).toBe(0);
  });

  it('missed = 0 credit and the whole block lost', () => {
    const t = one(blk({ plannedMin: 45, status: 'missed' }));
    expect(t.credit).toBe(0);
    expect(t.lost).toBe(45);
    expect(one(blk({ plannedMin: null, status: 'missed' })).lost).toBe(0);
  });

  it('pending = 0 credit, nothing lost', () => {
    const t = one(blk({ plannedMin: 45 }));
    expect(t.credit).toBe(0);
    expect(t.lost).toBe(0);
  });

  it('blockCredit defaults lateLost to 0', () => {
    expect(blockCredit({ plannedMin: 60, status: 'done' })).toBe(1);
    expect(blockCredit({ plannedMin: 0, status: 'done' }, 5)).toBe(1);
  });
});

describe('tasks', () => {
  it('score on their due date, or on the day they were marked missed', () => {
    expect(taskScoreDate({ due: '2026-12-10', done: false })).toBe('2026-12-10');
    expect(taskScoreDate({ due: '2026-12-10', done: false, missed: true, missedOn: '2026-12-12' })).toBe(
      '2026-12-12',
    );
    expect(taskScoreDate({ due: '2026-12-10', done: true, missed: true, missedOn: '2026-12-12' })).toBe(
      '2026-12-10',
    );
    expect(taskScoreDate({ done: false })).toBeNull();
  });
});

describe('day totals', () => {
  it('is null when nothing is planned', () => {
    expect(dayTotals([], [], '06:00').score).toBeNull();
    expect(scorePct(0, 0, 0)).toBeNull();
  });

  it('applies the 0.5 missed penalty to blocks and tasks, never below 0', () => {
    const blocks = [blk({ plannedMin: 60, status: 'done' }), blk({ plannedMin: 60, status: 'missed' })];
    const tasks = [{ done: true }, { done: false, missed: true }];
    const d = dayTotals(blocks, tasks, '06:00');
    // credit 2, missed 2 → (2 − 1) / 4 = 25%
    expect(d.score).toBe(25);
    expect(d.done).toBe(2);
    expect(d.missed).toBe(2);
    expect(dayTotals([blk({ plannedMin: 30, status: 'missed' })], []).score).toBe(0);
  });

  it('100% day', () => {
    expect(
      dayTotals(
        [blk({ plannedMin: 60, status: 'done' }), blk({ plannedMin: 30, status: 'done' })],
        [{ done: true }],
      ).score,
    ).toBe(100);
  });

  it('sums planned, saved and lost minutes', () => {
    const d = dayTotals(
      [
        blk({ plannedMin: 60, actualMin: 50, status: 'done' }),
        blk({ plannedMin: 60, actualMin: 70, status: 'done' }),
        blk({ plannedMin: 30, status: 'missed' }),
      ],
      [],
    );
    expect(d.plannedMin).toBe(150);
    expect(d.savedMin).toBe(10); // overrun isn't negative "saved"
    expect(d.lostMin).toBe(30);
  });

  it('anti-gaming: qualifies with ≥ 240 planned minutes or ≥ 5 items', () => {
    expect(dayTotals([blk({ plannedMin: 239 })], []).qualifies).toBe(false);
    expect(dayTotals([blk({ plannedMin: 240 })], []).qualifies).toBe(true);
    expect(
      dayTotals(
        [blk({ plannedMin: 5 }), blk({ plannedMin: 5 })],
        [{ done: true }, { done: true }, { done: false }],
      ).qualifies,
    ).toBe(true);
    expect(dayTotals([blk({ plannedMin: -20 })], []).plannedMin).toBe(0);
  });

  it('accepts precomputed timings', () => {
    const blocks = [blk({ plannedMin: 60, status: 'done' })];
    expect(dayTotals(blocks, [], '06:00', schedule(blocks, '06:00')).score).toBe(100);
  });
});

describe('period score', () => {
  it('uses the same formula over all items in the period', () => {
    expect(
      periodScore([
        { credit: 3, missed: 0, total: 4 },
        { credit: 1, missed: 1, total: 2 },
      ]),
    ).toBe(58); // (4 − 0.5) / 6
    expect(periodScore([])).toBe(0);
  });
});

describe('streaks', () => {
  const m = (o: Record<string, number | null>) => new Map(Object.entries(o));

  it('counts consecutive days at or above the line, including today once reached', () => {
    const s = m({ '2026-12-10': 80, '2026-12-11': 60, '2026-12-12': 90 });
    expect(computeStreak(s, '2026-12-12', 60)).toEqual({ current: 3, best: 3, freeDayOn: null });
  });

  it("today below the line doesn't break the streak yet", () => {
    const s = m({ '2026-12-10': 80, '2026-12-11': 70, '2026-12-12': 10 });
    expect(computeStreak(s, '2026-12-12', 60).current).toBe(2);
  });

  it('one missed day in any 7 is free: the streak goes on without counting it', () => {
    const s = m({ '2026-12-07': 90, '2026-12-08': 90, '2026-12-09': 20, '2026-12-10': 90 });
    // Still on the 9th's free day until the 16th; after that there is a new one to spare.
    expect(computeStreak(s, '2026-12-10')).toEqual({ current: 3, best: 3, freeDayOn: '2026-12-09' });
    for (const d of ['11', '12', '13', '14', '15', '16']) s.set(`2026-12-${d}`, 70);
    expect(computeStreak(s, '2026-12-15')).toMatchObject({ current: 8, freeDayOn: '2026-12-09' });
    expect(computeStreak(s, '2026-12-16')).toMatchObject({ current: 9, freeDayOn: null });
    // A day without a plan is a missed day too.
    expect(computeStreak(s, '2026-12-18')).toEqual({ current: 9, best: 9, freeDayOn: '2026-12-17' });
  });

  it('a second missed day within 7 cuts it back to the run after the first one', () => {
    const s = m({
      '2026-12-01': 90,
      '2026-12-02': 90,
      '2026-12-03': 90,
      '2026-12-04': 20,
      '2026-12-05': 90,
      '2026-12-07': 90,
    });
    expect(computeStreak(s, '2026-12-05')).toMatchObject({ current: 4, best: 4 });
    expect(computeStreak(s, '2026-12-07')).toEqual({ current: 2, best: 4, freeDayOn: '2026-12-06' });
  });

  it('two missed days in a row end it', () => {
    const s = m({ '2026-12-01': 90, '2026-12-02': 90 });
    expect(computeStreak(s, '2026-12-04')).toMatchObject({ current: 2, freeDayOn: '2026-12-03' });
    expect(computeStreak(s, '2026-12-05')).toEqual({ current: 0, best: 2, freeDayOn: null });
    expect(computeStreak(m({}), '2026-12-05')).toEqual({ current: 0, best: 0, freeDayOn: null });
  });

  it('without the free day, a gap or a low day breaks it (the original rule)', () => {
    const s = m({
      '2026-12-01': 90,
      '2026-12-02': 90,
      '2026-12-03': 90,
      '2026-12-04': 20,
      '2026-12-05': 90,
      '2026-12-07': 90,
      '2026-12-08': null,
      '2026-12-09': 61,
    });
    expect(computeStreak(s, '2026-12-09', 60, false)).toEqual({ current: 1, best: 3, freeDayOn: null });
  });

  it('uses the default line of 60 and ignores future days', () => {
    const s = m({ '2026-12-01': 59, '2026-12-02': 60, '2026-12-05': 100 });
    expect(computeStreak(s, '2026-12-02')).toEqual({ current: 1, best: 1, freeDayOn: null });
  });

  it('works across month and year ends', () => {
    expect(computeStreak(m({ '2026-12-31': 70, '2027-01-01': 70 }), '2027-01-01').current).toBe(2);
  });
});

describe('matches the original tracker exactly (randomised)', () => {
  const statuses: BlockStatus[] = ['pending', 'done', 'partial', 'missed'];
  let seed = 42;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
  const maybe = <T>(v: T) => (rnd() < 0.4 ? null : v);
  const time = () =>
    `${String(Math.floor(rnd() * 24)).padStart(2, '0')}:${String(Math.floor(rnd() * 12) * 5).padStart(2, '0')}`;

  it('5,000 random days give identical timings and scores', () => {
    for (let i = 0; i < 5000; i++) {
      const n = Math.floor(rnd() * 8);
      const blocks: ScoreBlock[] = Array.from({ length: n }, () => {
        const fixedStart = rnd() < 0.5 ? time() : null;
        return {
          plannedMin: maybe(Math.floor(rnd() * 180) + 1),
          actualMin: maybe(Math.floor(rnd() * 200)),
          fixedStart,
          // The one difference on purpose: the original could also call a block without a clock time late.
          startedAt: fixedStart && rnd() < 0.7 ? time() : null,
          status: pick(statuses),
        };
      });
      const tasks = Array.from({ length: Math.floor(rnd() * 4) }, () => {
        const done = rnd() < 0.5;
        return { done, missed: !done && rnd() < 0.5 };
      });
      const dayStart = time();
      const legacyBlocks = blocks.map((b) => ({
        planned: b.plannedMin,
        actual: b.actualMin,
        fixed: b.fixedStart ?? '',
        started: b.startedAt ?? '',
        status: b.status === 'pending' ? '' : b.status,
      }));

      const ours = schedule(blocks, dayStart);
      const theirs = legacy.schedule(legacyBlocks, dayStart);
      ours.forEach((o, k) => {
        const t = theirs[k];
        expect([o.planStart, o.start, o.end, o.late, o.lateLost, o.saved, o.lost, o.gap, o.dur]).toEqual([
          t.plan,
          t.start,
          t.end,
          t.late,
          t.lateLost,
          t.saved,
          t.lost,
          t.gap,
          t.dur,
        ]);
      });
      const d = dayTotals(blocks, tasks, dayStart);
      const l = legacy.dayScore(legacyBlocks, tasks, dayStart);
      expect(d.score).toBe(l.pct);
      expect(d.credit).toBeCloseTo(l.credit, 10);
      expect(d.missed).toBe(l.missed);
    }
  });
});

describe('spentMin', () => {
  it('counts actual minutes, else the plan, and nothing for a block that did not happen', () => {
    expect(spentMin({ plannedMin: 60, status: 'done' })).toBe(60);
    expect(spentMin({ plannedMin: 60, actualMin: 40, status: 'done' })).toBe(40);
    expect(spentMin({ plannedMin: 45, status: 'partial' })).toBe(23);
    expect(spentMin({ plannedMin: null, status: 'done' })).toBe(0);
    expect(spentMin({ plannedMin: 60, actualMin: 30, status: 'missed' })).toBe(0);
    expect(spentMin({ plannedMin: 60, status: 'pending' })).toBe(0);
  });
});
