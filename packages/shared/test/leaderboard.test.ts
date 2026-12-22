import { describe, expect, it } from 'vitest';
import {
  compareRank,
  consistencyScore,
  feedQuery,
  leaderboardQuery,
  markReadInput,
  periodWindow,
  streakMilestone,
} from '../src/index.js';

const q = (score: number | null, qualifies = true) => ({ score, qualifies });

describe('consistencyScore', () => {
  it('is 0.7 × average of qualifying days + 0.3 × share of days active', () => {
    // 3 qualifying days of 80 in a 7-day week: 0.7×80 + 0.3×(3/7×100) = 56 + 12.857… = 68.9
    expect(consistencyScore([q(80), q(80), q(80)], 7)).toEqual({
      cs: 68.9,
      avg: 80,
      activeDays: 3,
      ranked: true,
    });
    // every day at 100 → 100
    expect(consistencyScore([q(100), q(100), q(100), q(100)], 4).cs).toBe(100);
  });

  it('ignores days that are too small (anti-gaming) and days without a plan', () => {
    const r = consistencyScore([q(100, false), q(100, false), q(50), q(null)], 4);
    expect(r).toEqual({ cs: 42.5, avg: 50, activeDays: 1, ranked: false }); // 35 + 0.3×25
  });

  it('needs 3 qualifying days to be ranked; nothing → null', () => {
    expect(consistencyScore([q(90), q(90)], 2).ranked).toBe(false);
    expect(consistencyScore([], 7)).toEqual({ cs: null, avg: null, activeDays: 0, ranked: false });
    expect(consistencyScore([q(90)], 0).cs).toBeNull();
  });

  it('caps the active share at 100%', () => {
    expect(consistencyScore([q(60), q(60), q(60)], 1).cs).toBe(72); // 42 + 30
  });
});

describe('periodWindow', () => {
  it('week: Monday to today, previous full week', () => {
    expect(periodWindow('week', '2026-12-17', '2020-01-01')).toEqual({
      from: '2026-12-14',
      to: '2026-12-17',
      elapsed: 4,
      previous: { from: '2026-12-07', to: '2026-12-13', elapsed: 7 },
    });
  });

  it('month: 1st to today, previous full month (across a year end)', () => {
    expect(periodWindow('month', '2027-01-05', '2020-01-01')).toEqual({
      from: '2027-01-01',
      to: '2027-01-05',
      elapsed: 5,
      previous: { from: '2026-12-01', to: '2026-12-31', elapsed: 31 },
    });
  });

  it('never starts before sign-up; a brand-new account has no previous period', () => {
    expect(periodWindow('week', '2026-12-17', '2026-12-16')).toEqual({
      from: '2026-12-16',
      to: '2026-12-17',
      elapsed: 2,
      previous: null,
    });
    expect(periodWindow('month', '2026-12-17', '2026-11-20').previous).toEqual({
      from: '2026-11-20',
      to: '2026-11-30',
      elapsed: 11,
    });
  });

  it('all time runs from sign-up (or today if the clock says sign-up is later)', () => {
    expect(periodWindow('all', '2026-12-17', '2026-12-01')).toEqual({
      from: '2026-12-01',
      to: '2026-12-17',
      elapsed: 17,
      previous: null,
    });
    expect(periodWindow('all', '2026-12-17', '2026-12-18').from).toBe('2026-12-17');
    expect(periodWindow('week', '2026-12-17', '2026-12-18').from).toBe('2026-12-17');
  });
});

describe('compareRank', () => {
  const row = (cs: number | null, ranked: boolean, streak = 0, joinedAt = '2026-01-01') => ({
    cs,
    ranked,
    streak,
    joinedAt,
  });
  it('orders ranked by CS, then streak, then earlier sign-up; unranked last', () => {
    const rows = [
      row(70, true, 1, '2026-03-01'),
      row(90, false),
      row(80, true),
      row(70, true, 5),
      row(70, true, 1, '2026-02-01'),
      row(null, false),
    ];
    expect(rows.sort(compareRank).map((r) => [r.cs, r.ranked, r.streak, r.joinedAt])).toEqual([
      [80, true, 0, '2026-01-01'],
      [70, true, 5, '2026-01-01'],
      [70, true, 1, '2026-02-01'],
      [70, true, 1, '2026-03-01'],
      [90, false, 0, '2026-01-01'],
      [null, false, 0, '2026-01-01'],
    ]);
    expect(compareRank(row(50, true), row(50, true))).toBe(0);
    expect(compareRank(row(null, false), row(10, false))).toBeGreaterThan(0);
    expect(compareRank(row(10, false), row(null, false))).toBeLessThan(0);
    expect(compareRank(row(60, true, 0, '2026-05-01'), row(60, true, 0, '2026-04-01'))).toBeGreaterThan(0);
  });
});

describe('milestones and queries', () => {
  it('knows the streak milestones', () => {
    expect([2, 3, 7, 8, 100].map(streakMilestone)).toEqual([null, 3, 7, null, 100]);
  });
  it('a group board or feed needs a group id', () => {
    expect(leaderboardQuery.safeParse({ scope: 'group' }).success).toBe(false);
    expect(leaderboardQuery.parse({})).toEqual({ scope: 'friends', period: 'week' });
    expect(feedQuery.safeParse({ scope: 'group' }).success).toBe(false);
    expect(markReadInput.safeParse({}).success).toBe(false);
    expect(markReadInput.safeParse({ all: true }).success).toBe(true);
  });
});
