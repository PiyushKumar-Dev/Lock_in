/**
 * Best streak to show from the streak numbers cached on a user.
 * The cached best only counts finished days (see refreshStreak in modules/scores/service.ts), while the cached
 * current streak can include today, so the larger of the two is the best streak so far.
 */
export const shownBestStreak = (stats?: { currentStreak?: number; bestStreak?: number } | null) =>
  Math.max(stats?.bestStreak ?? 0, stats?.currentStreak ?? 0);
