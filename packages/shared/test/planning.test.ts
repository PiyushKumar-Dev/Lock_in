import { describe, expect, it } from 'vitest';
import {
  applyTemplateInput,
  blockInput,
  blockPatch,
  dayPut,
  categoryPatch,
  onboardingInput,
  settingsPatch,
} from '../src/index.js';

describe('planning schemas', () => {
  it('fills block defaults and turns empty times into null', () => {
    const b = blockInput.parse({ title: ' Read ', plannedMin: 30, fixedStart: '' });
    expect(b).toMatchObject({
      title: 'Read',
      status: 'pending',
      fixedStart: null,
      startedAt: null,
      actualMin: null,
      categoryId: null,
    });
  });
  it('rejects bad minutes, times and unknown fields', () => {
    expect(blockInput.safeParse({ plannedMin: -1 }).success).toBe(false);
    expect(blockInput.safeParse({ plannedMin: 1441 }).success).toBe(false);
    expect(blockPatch.safeParse({ startedAt: '7:00' }).success).toBe(false);
    expect(blockPatch.safeParse({ userId: 'x' }).success).toBe(false);
  });
  it('caps a day at 60 blocks', () => {
    expect(dayPut.safeParse({ blocks: Array.from({ length: 61 }, () => ({})) }).success).toBe(false);
  });
  it('applies only a format the person made: ready-made days are gone', () => {
    expect(applyTemplateInput.safeParse({}).success).toBe(false);
    expect(applyTemplateInput.safeParse({ starter: 'sunday' }).success).toBe(false);
    expect(applyTemplateInput.safeParse({ templateId: '64b7f0c2a1b2c3d4e5f60718' }).success).toBe(true);
  });
  it('changing one thing about a category leaves its icon and place in the menu alone', () => {
    expect(categoryPatch.parse({ name: 'Painting' })).toEqual({ name: 'Painting' });
  });
  it('hides each page once, and never Today or Settings', () => {
    expect(settingsPatch.parse({ hiddenPages: ['health', 'health'] })).toEqual({ hiddenPages: ['health'] });
    expect(settingsPatch.safeParse({ hiddenPages: ['today'] }).success).toBe(false);
    expect(onboardingInput.safeParse({ starter: null }).success).toBe(true); // old cached website
  });
});
