import { Router } from 'express';
import { Types } from 'mongoose';
import {
  feedQuery,
  idParams,
  reactInput,
  REACTIONS,
  type EventType,
  type FeedEventDto,
  type ReactionEmoji,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { params, uid } from '../../lib/http.js';
import { ActivityEvent, Reaction } from '../../models/Activity.js';
import { Group } from '../../models/Group.js';
import { User } from '../../models/User.js';
import { CARD_FIELDS, friendIds, oid, toCard } from '../social/access.js';
import { notify } from './service.js';

const PAGE = 20;

/** Which privacy switch has to be on for others to see each kind of event. */
const SWITCH: Record<EventType, 'showDayScore' | 'showStreak' | 'showWeekScore' | 'showMainGoal' | null> = {
  perfect_day: 'showDayScore',
  streak: 'showStreak',
  best_week: 'showWeekScore',
  goal_achieved: 'showMainGoal',
  group_join: null,
};
const ALL_TYPES = Object.keys(SWITCH) as EventType[];

type Author = { _id: Types.ObjectId; privacy?: Record<string, unknown> | null };
/** The event types each author lets others see (you always see all of your own). */
function allowedTypes(a: Author, viewer: string): EventType[] {
  if (String(a._id) === viewer) return ALL_TYPES;
  // A private profile shares no progress. Joining a group stays visible: its members can see each other anyway.
  if (a.privacy?.profile === 'private') return ['group_join'];
  return ALL_TYPES.filter((t) => SWITCH[t] === null || a.privacy?.[SWITCH[t]!] !== false);
}

/**
 * A Mongo filter: events by these authors, of the types each allows. "Joined a group" events are shown
 * only for groups the viewer is in (`joinGroups`), so a friend's other groups stay private.
 */
function visibleFilter(authors: Author[], viewer: string, joinGroups: Types.ObjectId[]) {
  const groups = new Map<string, Types.ObjectId[]>();
  for (const a of authors) {
    const key = allowedTypes(a, viewer).join(',');
    groups.set(key, [...(groups.get(key) ?? []), a._id]);
  }
  const or = [...groups].map(([types, ids]) => ({ userId: { $in: ids }, type: { $in: types.split(',') } }));
  const joins = { $or: [{ type: { $ne: 'group_join' } }, { groupId: { $in: joinGroups } }] };
  return { $and: [{ $or: or.length ? or : [{ _id: null }] }, joins] };
}

async function authorsFor(viewer: string, scope: 'friends' | 'group', groupId?: string): Promise<Author[]> {
  if (scope === 'group') {
    const g = await Group.findOne({ _id: groupId, 'members.userId': oid(viewer) }, { members: 1 }).lean();
    if (!g) throw notFound('Group not found');
    return User.find({ _id: { $in: g.members.map((m) => m.userId) } }, { privacy: 1 }).lean();
  }
  return User.find({ _id: { $in: [oid(viewer), ...(await friendIds(viewer))] } }, { privacy: 1 }).lean();
}

/** May the viewer see (and so react to) this event? Yours, a friend's, or a group-mate's, within their privacy. */
async function canSee(viewer: string, ev: { userId: unknown; type: string; groupId?: unknown }) {
  const author = String(ev.userId);
  if (author === viewer) return true;
  // A "joined a group" event is only visible to members of that group (same rule as the feed).
  if (ev.type === 'group_join' && !(await Group.exists({ _id: ev.groupId, 'members.userId': oid(viewer) })))
    return false;
  const [isFriend, shareGroup, a] = await Promise.all([
    friendIds(viewer).then((ids) => ids.some((i) => String(i) === author)),
    Group.exists({ 'members.userId': { $all: [oid(viewer), oid(author)] } }),
    User.findById(author, { privacy: 1 }).lean(),
  ]);
  return Boolean((isFriend || shareGroup) && a && allowedTypes(a, viewer).includes(ev.type as EventType));
}

const encodeCursor = (d: Date, id: unknown) => `${d.toISOString()}|${String(id)}`;
function decodeCursor(c?: string) {
  if (!c) return {};
  const [iso, id] = c.split('|');
  const at = new Date(iso ?? '');
  if (Number.isNaN(at.getTime()) || !/^[a-f0-9]{24}$/.test(id ?? '')) throw badRequest('Bad cursor');
  return { $or: [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: new Types.ObjectId(id) } }] };
}

export function feedRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', validate({ query: feedQuery }), async (req, res) => {
    const me = uid(req);
    const q = req.validated!.query as { scope: 'friends' | 'group'; groupId?: string; cursor?: string };
    const authors = await authorsFor(me, q.scope, q.groupId);
    // Group feed: joins of that group only. Friends feed: joins of groups you're in too.
    const joinGroups =
      q.scope === 'group'
        ? [oid(q.groupId!)]
        : (await Group.find({ 'members.userId': oid(me) }, { _id: 1 }).lean()).map((g) => g._id);
    const filter = { $and: [visibleFilter(authors, me, joinGroups), decodeCursor(q.cursor)] };
    const rows = await ActivityEvent.find(filter as unknown as Parameters<typeof ActivityEvent.find>[0])
      .sort({ createdAt: -1, _id: -1 })
      .limit(PAGE + 1)
      .lean();
    const page = rows.slice(0, PAGE);
    const ids = page.map((e) => e._id);
    const [users, counts, mine] = await Promise.all([
      User.find({ _id: { $in: [...new Set(page.map((e) => String(e.userId)))] } }, CARD_FIELDS).lean(),
      Reaction.aggregate<{ _id: { e: Types.ObjectId; emoji: ReactionEmoji }; n: number }>([
        { $match: { eventId: { $in: ids } } },
        { $group: { _id: { e: '$eventId', emoji: '$emoji' }, n: { $sum: 1 } } },
      ]),
      Reaction.find({ eventId: { $in: ids }, userId: oid(me) }, { eventId: 1, emoji: 1 }).lean(),
    ]);
    const userBy = new Map(users.map((u) => [String(u._id), toCard(u)]));
    const myBy = new Map(mine.map((m) => [String(m.eventId), m.emoji as ReactionEmoji]));
    const items: FeedEventDto[] = page.flatMap((e) => {
      const user = userBy.get(String(e.userId));
      if (!user) return [];
      const reactions = Object.fromEntries(REACTIONS.map((x) => [x, 0])) as Record<ReactionEmoji, number>;
      for (const c of counts) if (String(c._id.e) === String(e._id)) reactions[c._id.emoji] = c.n;
      return [
        {
          id: String(e._id),
          user,
          type: e.type as EventType,
          payload: (e.payload ?? {}) as FeedEventDto['payload'],
          createdAt: (e as unknown as { createdAt: Date }).createdAt.toISOString(),
          reactions,
          myReaction: myBy.get(String(e._id)) ?? null,
          mine: String(e.userId) === me,
        },
      ];
    });
    const last = page.at(-1);
    res.json({
      items,
      nextCursor:
        rows.length > PAGE && last
          ? encodeCursor((last as unknown as { createdAt: Date }).createdAt, last._id)
          : null,
    });
  });

  return r;
}

/** /events/:id/react — one reaction per person per event; sending another emoji replaces it. */
export function eventsRouter() {
  const r = Router();
  r.use(requireAuth);

  r.post('/:id/react', validate({ params: idParams, body: reactInput }), async (req, res) => {
    const me = uid(req);
    const ev = await ActivityEvent.findById(params<{ id: string }>(req).id).lean();
    if (!ev || !(await canSee(me, ev))) throw notFound('Event not found');
    const { emoji } = req.body as { emoji: ReactionEmoji };
    const before = await Reaction.findOneAndUpdate(
      { eventId: ev._id, userId: oid(me) },
      { $set: { emoji } },
      { upsert: true },
    ).lean();
    // Tell the author once per person per event (changing the emoji doesn't ping them again).
    if (!before)
      await notify(String(ev.userId), 'reaction', {
        actorId: me,
        payload: { eventId: String(ev._id), emoji, eventType: ev.type },
        dedupeKey: `reaction:${String(ev._id)}:${me}`,
      });
    res.status(204).end();
  });

  r.delete('/:id/react', validate({ params: idParams }), async (req, res) => {
    await Reaction.deleteOne({ eventId: params<{ id: string }>(req).id, userId: oid(uid(req)) });
    res.status(204).end();
  });

  return r;
}
