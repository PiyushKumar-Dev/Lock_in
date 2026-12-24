import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCK, LOCK_IDS, LOCKS, lockEarned, nextLock } from '../src/locks.js';

describe('locks', () => {
  it('starts everyone with the free ones, cheapest first', () => {
    expect(LOCKS.filter((l) => lockEarned(l.id, 0)).map((l) => l.id)).toEqual([
      'brass',
      'mint',
      'sky',
      'bubblegum',
    ]);
    expect(LOCKS.map((l) => l.days)).toEqual([...LOCKS.map((l) => l.days)].sort((a, b) => a - b));
    expect(LOCK_IDS).toContain(DEFAULT_LOCK);
  });

  it('earns one the day the best streak reaches it', () => {
    expect(lockEarned('lava', 6)).toBe(false);
    expect(lockEarned('lava', 7)).toBe(true);
    expect(nextLock(0)?.id).toBe('tiger');
    expect(nextLock(7)?.id).toBe('galaxy');
    expect(nextLock(100)).toBeNull();
  });
});
