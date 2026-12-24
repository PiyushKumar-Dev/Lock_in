/*
 * Your lock: the padlock you press to start, and the picture friends see next to your name. Four colours are
 * free. The others are earned with a streak and stay yours, because they look at your best streak, not the
 * running one. How each lock looks is up to the web app (components/lock).
 */
export const LOCKS = [
  { id: 'brass', name: 'Brass', days: 0 },
  { id: 'mint', name: 'Mint', days: 0 },
  { id: 'sky', name: 'Sky', days: 0 },
  { id: 'bubblegum', name: 'Bubblegum', days: 0 },
  { id: 'tiger', name: 'Tiger', days: 3 },
  { id: 'lava', name: 'Lava', days: 7 },
  { id: 'galaxy', name: 'Galaxy', days: 14 },
  { id: 'camo', name: 'Camo', days: 30 },
  { id: 'diamond', name: 'Diamond', days: 50 },
  { id: 'gold', name: 'Gold', days: 100 },
] as const;

export type Lock = (typeof LOCKS)[number];
export type LockId = Lock['id'];
export const LOCK_IDS = LOCKS.map((l) => l.id) as [LockId, ...LockId[]];
export const DEFAULT_LOCK: LockId = 'brass';

/** Whether a best streak of this many days has earned the lock. */
export const lockEarned = (id: LockId, bestStreak: number) =>
  LOCKS.some((l) => l.id === id && bestStreak >= l.days);

/** The next lock to earn, or null when every lock is yours. */
export const nextLock = (bestStreak: number): Lock | null => LOCKS.find((l) => l.days > bestStreak) ?? null;
