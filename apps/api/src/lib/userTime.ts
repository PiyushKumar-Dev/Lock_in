import { nowIn } from '@lockin/shared';
import { User } from '../models/User.js';
import { notFound } from './errors.js';

/** The user's settings plus "today" in their own time zone. */
export async function userClock(userId: string) {
  const u = await User.findById(userId, { timezone: 1, settings: 1, createdAt: 1 }).lean();
  if (!u) throw notFound('User not found');
  return {
    timezone: u.timezone,
    today: nowIn(u.timezone).date,
    dayStart: u.settings?.dayStart ?? undefined,
    streakAt: u.settings?.streakAt ?? 60,
    createdAt: (u as unknown as { createdAt: Date }).createdAt,
  };
}
