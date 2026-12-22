import { describe, expect, it } from 'vitest';
import {
  bodyPut,
  dietPut,
  legacyImportInput,
  mainGoalPut,
  metricInput,
  metricLogPut,
  metricMet,
  profilePatch,
  settingsPatch,
  sumBy,
  workoutPut,
} from '../src/index.js';

describe('health schemas and helpers', () => {
  it('diet entries default and validate', () => {
    expect(dietPut.parse({ entries: [{ name: 'Oats' }] })).toEqual({
      water: null,
      entries: [{ meal: 'Other', name: 'Oats', protein: null, kcal: null }],
    });
    expect(dietPut.safeParse({ entries: [{ meal: 'Brunch' }] }).success).toBe(false);
    expect(dietPut.safeParse({ water: 25, entries: [] }).success).toBe(false);
  });

  it('workouts and body', () => {
    expect(workoutPut.parse({ entries: [{ name: 'Run' }] }).entries[0]).toEqual({
      name: 'Run',
      detail: '',
      minutes: null,
      done: false,
    });
    expect(bodyPut.parse({})).toEqual({ waist: null, weight: null });
    expect(bodyPut.safeParse({ weight: -1 }).success).toBe(false);
  });

  it('metrics: defaults, logs, and whether a value met its target', () => {
    expect(metricInput.parse({ name: 'Pages' })).toEqual({
      name: 'Pages',
      unit: '',
      target: null,
      better: 'higher',
    });
    expect(metricLogPut.safeParse({ values: { 'not-an-id': 1 } }).success).toBe(false);
    expect(metricLogPut.safeParse({ values: { ['a'.repeat(24)]: null } }).success).toBe(true);
    expect(metricMet({ target: 4, better: 'higher' }, 5)).toBe(true);
    expect(metricMet({ target: 4, better: 'higher' }, 3)).toBe(false);
    expect(metricMet({ target: 2, better: 'lower' }, 1.5)).toBe(true);
    expect(metricMet({ target: 2, better: 'lower' }, 3)).toBe(false);
    expect(metricMet({ target: null, better: 'higher' }, 3)).toBeNull();
    expect(metricMet({ target: 2, better: 'higher' }, null)).toBeNull();
  });

  it('sumBy rounds to one decimal and skips empty values', () => {
    expect(sumBy([{ p: 10.25 }, { p: null }, { p: 5.1 }], (x) => x.p)).toBe(15.4);
    expect(sumBy([], () => 1)).toBe(0);
  });
});

describe('account schemas', () => {
  it('profile: https avatars only, empty clears', () => {
    expect(profilePatch.parse({ avatarUrl: '' })).toEqual({ avatarUrl: null });
    expect(profilePatch.safeParse({ avatarUrl: 'http://x.y/a.png' }).success).toBe(false);
    expect(profilePatch.safeParse({ timezone: 'Mars/Base' }).success).toBe(false);
  });
  it('settings, main goal, import', () => {
    expect(settingsPatch.safeParse({ dayStart: '25:00' }).success).toBe(false);
    expect(mainGoalPut.parse({ title: 'Job', targetDate: '', company: '' })).toEqual({
      title: 'Job',
      targetDate: null,
      company: null,
    });
    expect(legacyImportInput.parse({ data: { days: {} } })).toMatchObject({ mode: 'merge', dryRun: false });
  });
});
