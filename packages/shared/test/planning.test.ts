import { describe, expect, it } from 'vitest';
import {
  applyTemplateInput,
  blockInput,
  blockPatch,
  dayPut,
  STARTER_TEMPLATES,
  starterByKey,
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
  it('apply-template needs exactly one source', () => {
    expect(applyTemplateInput.safeParse({}).success).toBe(false);
    expect(applyTemplateInput.safeParse({ starter: 'sunday' }).success).toBe(true);
    expect(
      applyTemplateInput.safeParse({ starter: 'sunday', templateId: '64b7f0c2a1b2c3d4e5f60718' }).success,
    ).toBe(false);
  });
  it('ships four generic starters with valid blocks', () => {
    expect(STARTER_TEMPLATES.map((t) => t.key)).toEqual([
      'student-library',
      'work-day',
      'exam-day',
      'sunday',
    ]);
    expect(starterByKey('nope')).toBeUndefined();
    for (const t of STARTER_TEMPLATES) for (const b of t.blocks) expect(b.plannedMin).toBeGreaterThan(0);
  });
});
