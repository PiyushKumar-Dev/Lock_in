import type { MeDto } from '@lockin/shared';
import type { UserDoc } from '../../models/User.js';
import { shownBestStreak } from '../../lib/streak.js';

export function toMeDto(u: UserDoc): MeDto {
  const s = u.settings!;
  const p = u.privacy!;
  return {
    id: u._id.toString(),
    email: u.email,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl ?? null,
    bio: u.bio ?? null,
    about: { role: u.about?.role ?? null, focus: u.about?.focus ?? null },
    timezone: u.timezone,
    country: u.country ?? null,
    emailVerified: u.emailVerified,
    onboarded: Boolean(u.onboardedAt),
    settings: {
      dayStart: s.dayStart,
      streakAt: s.streakAt,
      proteinTarget: s.proteinTarget ?? null,
      kcalTarget: s.kcalTarget ?? null,
      waterTarget: s.waterTarget ?? null,
      hiddenPages: [...(s.hiddenPages ?? [])],
      lock: s.lock,
    },
    privacy: {
      profile: p.profile,
      showDayScore: p.showDayScore,
      showStreak: p.showStreak,
      showWeekScore: p.showWeekScore,
      showHeatmap: p.showHeatmap,
      showMainGoal: p.showMainGoal,
      showAbout: p.showAbout,
      shareDayPlan: p.shareDayPlan,
    },
    mainGoal: u.mainGoal
      ? {
          title: u.mainGoal.title,
          targetDate: u.mainGoal.targetDate ?? null,
          done: u.mainGoal.done,
          doneAt: u.mainGoal.doneAt ? u.mainGoal.doneAt.toISOString() : null,
          company: u.mainGoal.company ?? null,
        }
      : null,
    stats: { currentStreak: u.stats?.currentStreak ?? 0, bestStreak: shownBestStreak(u.stats) },
    createdAt: (u as unknown as { createdAt: Date }).createdAt.toISOString(),
  };
}
