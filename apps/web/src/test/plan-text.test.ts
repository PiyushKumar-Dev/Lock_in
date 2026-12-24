import { describe, expect, it } from 'vitest';
import { parsePlan } from '../lib/parsePlan';

const one = (s: string) => parsePlan(s)[0];

describe('Planning by typing', () => {
  it('reads several blocks from one line', () => {
    expect(parsePlan('Maths 60, Physics 1h 30, Gym 6pm 45m')).toEqual([
      { title: 'Maths', plannedMin: 60, fixedStart: null },
      { title: 'Physics', plannedMin: 90, fixedStart: null },
      { title: 'Gym', plannedMin: 45, fixedStart: '18:00' },
    ]);
  });

  it('gives a block 30 minutes when no length is typed', () => {
    expect(one('Read a book')).toEqual({ title: 'Read a book', plannedMin: 30, fixedStart: null });
  });

  it('understands hours, minutes and clock times', () => {
    expect(one('Sleep 23:00 8h')).toEqual({ title: 'Sleep', plannedMin: 480, fixedStart: '23:00' });
    expect(one('Practice paper 1.5 hours')).toEqual({
      title: 'Practice paper',
      plannedMin: 90,
      fixedStart: null,
    });
    expect(one('Call home at 12:30 pm 20 min')).toEqual({
      title: 'Call home',
      plannedMin: 20,
      fixedStart: '12:30',
    });
    expect(one('Run 12am 30')).toEqual({ title: 'Run', plannedMin: 30, fixedStart: '00:00' });
  });

  it('keeps numbers that belong to the name', () => {
    expect(one('Revise chapter 15')).toMatchObject({ title: 'Revise chapter 15', plannedMin: 30 });
    expect(one('Class 10 notes 45')).toMatchObject({ title: 'Class 10 notes', plannedMin: 45 });
    expect(one('Solve 7 problems')).toMatchObject({ title: 'Solve 7 problems', plannedMin: 30 });
  });

  it('ignores empty pieces and lines without a name', () => {
    expect(parsePlan(' , 45 min,, \n Tea')).toEqual([{ title: 'Tea', plannedMin: 30, fixedStart: null }]);
    expect(parsePlan('')).toEqual([]);
  });
});
