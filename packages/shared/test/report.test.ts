import { describe, expect, it } from 'vitest';
import { countryCode, COUNTRY_CODES, summariseReport } from '../src/index.js';

describe('summariseReport', () => {
  it('averages only the days with a score and finds the best one', () => {
    expect(
      summariseReport([
        { date: '2026-12-14', score: 50 },
        { date: '2026-12-15', score: null },
        { date: '2026-12-16', score: 91 },
        { date: '2026-12-17', score: 0 },
      ]),
    ).toEqual({ average: 47, activeDays: 3, best: { date: '2026-12-16', score: 91 } });
  });
  it('is empty when nothing was scored', () => {
    expect(summariseReport([{ date: '2026-12-14', score: null }])).toEqual({
      average: null,
      activeDays: 0,
      best: null,
    });
  });
});

describe('countryCode', () => {
  it('accepts real codes in any case and refuses the rest', () => {
    expect(COUNTRY_CODES).toHaveLength(249);
    expect(countryCode.parse(' in ')).toBe('IN');
    expect(countryCode.safeParse('XX').success).toBe(false);
  });
});
