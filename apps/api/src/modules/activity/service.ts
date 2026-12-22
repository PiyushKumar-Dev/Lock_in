import type { EventType, NotificationType } from '@lockin/shared';
import { ActivityEvent, Notification } from '../../models/Activity.js';
import { logger } from '../../lib/logger.js';

const isDup = (e: unknown) => (e as { code?: number }).code === 11000;

/**
 * Posts a feed event. Never throws: a feed problem must not break the action that caused it
 * (joining a group, achieving a goal…). A repeated `dedupeKey` is silently ignored.
 */
export async function addEvent(
  userId: string,
  type: EventType,
  payload: Record<string, string | number | null>,
  opts: { dedupeKey: string; groupId?: string | null },
) {
  try {
    await ActivityEvent.create({
      userId,
      type,
      payload,
      groupId: opts.groupId ?? null,
      dedupeKey: opts.dedupeKey,
    });
    return true;
  } catch (e) {
    if (!isDup(e)) logger.error({ err: e, type }, 'could not add feed event');
    return false;
  }
}

/** Puts something in someone's bell. Same rules as addEvent: never throws, duplicates are ignored. */
export async function notify(
  userId: string,
  type: NotificationType,
  opts: {
    actorId?: string | null;
    payload?: Record<string, string | number | null>;
    dedupeKey?: string;
  } = {},
) {
  if (opts.actorId && opts.actorId === userId) return false; // no notifications about yourself
  try {
    await Notification.create({
      userId,
      type,
      actorId: opts.actorId ?? null,
      payload: opts.payload ?? {},
      dedupeKey: opts.dedupeKey,
    });
    return true;
  } catch (e) {
    if (!isDup(e)) logger.error({ err: e, type }, 'could not add notification');
    return false;
  }
}
