import { describe, expect, it } from 'vitest';
import { addMonths, monthGoalInput, taskInput, taskPatch, taskQuery, weekPut } from '../src/index.js';

describe('tracking schemas', () => {
  it('task defaults and validation', () => {
    expect(taskInput.parse({ title: 'Pay rent', due: '' })).toMatchObject({
      scope: 'day',
      priority: 2,
      due: null,
      budget: null,
    });
    expect(taskInput.safeParse({ title: '' }).success).toBe(false);
    expect(taskInput.safeParse({ title: 'x', priority: 4 }).success).toBe(false);
    expect(taskInput.safeParse({ title: 'x', scope: 'grocery' }).success).toBe(false);
    expect(taskPatch.safeParse({ doneAt: '2026-01-01' }).success).toBe(false);
    expect(taskQuery.parse({ limit: '20' }).limit).toBe(20);
  });
  it('week needs exactly 7 days', () => {
    expect(weekPut.safeParse({ goals: [], days: [[], [], []] }).success).toBe(false);
    expect(
      weekPut.safeParse({ goals: [{ title: 'Ship' }], days: [[], [], [], [], [], [], []] }).success,
    ).toBe(true);
  });
  it('month goals and month maths', () => {
    expect(monthGoalInput.safeParse({ month: '2026-13', title: 'x' }).success).toBe(false);
    expect(monthGoalInput.parse({ month: '2026-12', title: 'x' }).status).toBe('not_started');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });
});
