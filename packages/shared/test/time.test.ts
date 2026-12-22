import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  dateRange,
  fmtDur,
  hm2m,
  m2hm,
  mondayOf,
  monthDates,
  nowIn,
  weekdayIndex,
} from '../src/time.js';

describe('time helpers', () => {
  it('converts HH:mm', () => {
    expect(hm2m('06:30')).toBe(390);
    expect(hm2m('')).toBeNull();
    expect(hm2m(null)).toBeNull();
    expect(hm2m('25:00')).toBeNull();
    expect(m2hm(390)).toBe('06:30');
    expect(m2hm(1440 + 30)).toBe('00:30');
    expect(m2hm(-10)).toBe('23:50');
  });
  it('formats durations', () => {
    expect(fmtDur(45)).toBe('45m');
    expect(fmtDur(65)).toBe('1h 05m');
    expect(fmtDur(-30)).toBe('−30m');
  });
  it('does date maths on strings', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(weekdayIndex('2026-12-14')).toBe(0); // Monday
    expect(weekdayIndex('2026-12-20')).toBe(6); // Sunday
    expect(mondayOf('2026-12-20')).toBe('2026-12-14');
    expect(dateRange('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(monthDates('2027-02')).toHaveLength(28);
    expect(monthDates('2028-02').at(-1)).toBe('2028-02-29');
  });
  it('reads the wall clock in a time zone', () => {
    const at = new Date('2026-12-14T20:45:00Z');
    expect(nowIn('Asia/Kolkata', at)).toEqual({ date: '2026-12-15', time: '02:15', minutes: 135 });
    expect(nowIn('America/New_York', at)).toEqual({ date: '2026-12-14', time: '15:45', minutes: 945 });
    expect(nowIn('UTC').date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('daysBetween', () => {
  it('counts whole days in either direction and across leap years', () => {
    expect(daysBetween('2026-01-01', '2026-01-03')).toBe(2);
    expect(daysBetween('2026-01-03', '2026-01-01')).toBe(-2);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-12-16', '2026-12-16')).toBe(0);
  });
});
