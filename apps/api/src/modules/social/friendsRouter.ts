import { Router } from 'express';
import {
  friendRequestInput,
  idParams,
  MAX_FRIENDS,
  MAX_PENDING_OUT,
  nowIn,
  requestsQuery,
  userIdParams,
  type FriendDto,
  type FriendRequestDto,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { params, uid } from '../../lib/http.js';
import { User } from '../../models/User.js';
import { DailyScore } from '../../models/DailyScore.js';
import { Friendship, pairKey } from '../../models/Friendship.js';
import { CARD_FIELDS, oid, toCard } from './access.js';
import { notify } from '../activity/service.js';

const day = () => new Date().toISOString().slice(0, 10);

const otherOf = (f: { requester: unknown; addressee: unknown }, me: string) =>
  String(f.requester) === me ? String(f.addressee) : String(f.requester);

async function countFriends(userId: string) {
  const id = oid(userId);
  return Friendship.countDocuments({ status: 'accepted', $or: [{ requester: id }, { addressee: id }] });
}

export function friendsRouter() {
  const r = Router();
  r.use(requireAuth);

  /** Your friends, newest first, with today's score and streak where they share them. */
  r.get('/', async (req, res) => {
    const me = uid(req);
    const id = oid(me);
    const rows = await Friendship.find({ status: 'accepted', $or: [{ requester: id }, { addressee: id }] })
      .sort({ acceptedAt: -1 })
      .lean();
    const users = await User.find(
      { _id: { $in: rows.map((f) => otherOf(f, me)) } },
      { ...CARD_FIELDS, timezone: 1, privacy: 1, stats: 1 },
    ).lean();
    const byId = new Map(users.map((u) => [String(u._id), u]));
    // One query for everyone's "today" (each in their own time zone).
    const todays = users.map((u) => ({ userId: u._id, date: nowIn(u.timezone).date }));
    const scores = todays.length
      ? await DailyScore.find({ $or: todays }, { userId: 1, date: 1, score: 1 }).lean()
      : [];
    const scoreBy = new Map(scores.map((s) => [String(s.userId), s.score]));
    const items: FriendDto[] = rows.flatMap((f) => {
      const u = byId.get(otherOf(f, me));
      if (!u) return [];
      const open = u.privacy?.profile !== 'private';
      return [
        {
          user: toCard(u),
          since: (f.acceptedAt ?? (f as unknown as { updatedAt: Date }).updatedAt).toISOString(),
          today: open && u.privacy?.showDayScore ? (scoreBy.get(String(u._id)) ?? null) : undefined,
          streak: open && u.privacy?.showStreak ? (u.stats?.currentStreak ?? 0) : undefined,
        },
      ];
    });
    res.json({ items });
  });

  r.get('/requests', validate({ query: requestsQuery }), async (req, res) => {
    const me = oid(uid(req));
    const { direction } = req.validated!.query as { direction: 'in' | 'out' };
    const rows = await Friendship.find({
      status: 'pending',
      ...(direction === 'in' ? { addressee: me } : { requester: me }),
    })
      .sort({ updatedAt: -1 })
      .limit(200)
      .lean();
    const otherIds = rows.map((f) => (direction === 'in' ? f.requester : f.addressee));
    const users = new Map(
      (await User.find({ _id: { $in: otherIds } }, CARD_FIELDS).lean()).map((u) => [String(u._id), u]),
    );
    const items: FriendRequestDto[] = rows.flatMap((f) => {
      const u = users.get(String(direction === 'in' ? f.requester : f.addressee));
      return u
        ? [
            {
              id: String(f._id),
              user: toCard(u),
              direction,
              createdAt: (f as unknown as { updatedAt: Date }).updatedAt.toISOString(),
            },
          ]
        : [];
    });
    res.json({ items });
  });

  /** People you have blocked (so you can unblock them). */
  r.get('/blocked', async (req, res) => {
    const me = oid(uid(req));
    const rows = await Friendship.find({ status: 'blocked', blockedBy: me }).sort({ updatedAt: -1 }).lean();
    const ids = rows.map((f) => (String(f.requester) === String(me) ? f.addressee : f.requester));
    const users = await User.find({ _id: { $in: ids } }, CARD_FIELDS)
      .sort({ username: 1 })
      .lean();
    res.json({ items: users.map(toCard) });
  });

  /**
   * Send a request by username. If they already asked you, this accepts theirs instead.
   * Private profiles and anyone in a block with you answer "not found", so nothing is revealed.
   */
  r.post('/requests', validate({ body: friendRequestInput }), async (req, res) => {
    const me = uid(req);
    const target = await User.findOne({ username: req.body.username }, { privacy: 1 }).lean();
    if (!target) throw notFound('No one with that username');
    const them = String(target._id);
    if (them === me) throw badRequest("You can't add yourself");
    const pair = pairKey(me, them);
    const existing = await Friendship.findOne({ pair });
    if (existing?.status === 'blocked') throw notFound('No one with that username');
    if (existing?.status === 'accepted') throw conflict("You're already friends");
    if (existing?.status === 'pending' && String(existing.requester) === me)
      throw conflict('Request already sent');
    if (existing?.status === 'pending') {
      // They asked first: saying "add" back means yes.
      if ((await countFriends(me)) >= MAX_FRIENDS)
        throw badRequest(`You can have at most ${MAX_FRIENDS} friends`);
      existing.status = 'accepted';
      existing.acceptedAt = new Date();
      await existing.save();
      await notify(them, 'friend_accepted', { actorId: me, dedupeKey: `facc:${pair}:${day()}` });
      return res.status(200).json({ id: String(existing._id), status: 'accepted' });
    }
    if (target.privacy?.profile === 'private') throw notFound('No one with that username');
    const out = await Friendship.countDocuments({ requester: oid(me), status: 'pending' });
    if (out >= MAX_PENDING_OUT)
      throw badRequest(`You have ${MAX_PENDING_OUT} requests waiting. Cancel some first.`);
    if ((await countFriends(me)) >= MAX_FRIENDS)
      throw badRequest(`You can have at most ${MAX_FRIENDS} friends`);
    // A declined request can be sent again; the row is reused (one row per pair).
    const f = await Friendship.findOneAndUpdate(
      { pair },
      {
        $set: {
          requester: oid(me),
          addressee: target._id,
          status: 'pending',
          blockedBy: null,
          acceptedAt: null,
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    // At most one bell per person per day, so re-sending after a decline can't be used to spam.
    await notify(them, 'friend_request', { actorId: me, dedupeKey: `freq:${me}:${them}:${day()}` });
    res.status(201).json({ id: String(f._id), status: 'pending' });
  });

  r.post('/requests/:id/accept', validate({ params: idParams }), async (req, res) => {
    const me = uid(req);
    if ((await countFriends(me)) >= MAX_FRIENDS)
      throw badRequest(`You can have at most ${MAX_FRIENDS} friends`);
    const f = await Friendship.findOneAndUpdate(
      { _id: params<{ id: string }>(req).id, addressee: oid(me), status: 'pending' },
      { $set: { status: 'accepted', acceptedAt: new Date() } },
      { returnDocument: 'after' },
    );
    if (!f) throw notFound('Request not found');
    await notify(String(f.requester), 'friend_accepted', {
      actorId: me,
      dedupeKey: `facc:${f.pair}:${day()}`,
    });
    res.json({ id: String(f._id), status: 'accepted' });
  });

  r.post('/requests/:id/decline', validate({ params: idParams }), async (req, res) => {
    const f = await Friendship.findOneAndUpdate(
      { _id: params<{ id: string }>(req).id, addressee: oid(uid(req)), status: 'pending' },
      { $set: { status: 'declined' } },
    );
    if (!f) throw notFound('Request not found');
    res.status(204).end();
  });

  /** Take back a request you sent. */
  r.delete('/requests/:id', validate({ params: idParams }), async (req, res) => {
    const f = await Friendship.findOneAndDelete({
      _id: params<{ id: string }>(req).id,
      requester: oid(uid(req)),
      status: 'pending',
    });
    if (!f) throw notFound('Request not found');
    res.status(204).end();
  });

  r.delete('/:userId', validate({ params: userIdParams }), async (req, res) => {
    const f = await Friendship.findOneAndDelete({
      pair: pairKey(uid(req), params<{ userId: string }>(req).userId),
      status: 'accepted',
    });
    if (!f) throw notFound('Not friends');
    res.status(204).end();
  });

  /** Block: ends any friendship or request, and hides you from each other everywhere. */
  r.post('/:userId/block', validate({ params: userIdParams }), async (req, res) => {
    const me = uid(req);
    const them = params<{ userId: string }>(req).userId;
    if (them === me) throw badRequest("You can't block yourself");
    if (!(await User.exists({ _id: them }))) throw notFound('User not found');
    const pair = pairKey(me, them);
    const existing = await Friendship.findOne({ pair }).lean();
    // If they already blocked you, leave their block in place (and don't reveal it).
    if (existing?.status === 'blocked' && String(existing.blockedBy) !== me) return res.status(204).end();
    await Friendship.updateOne(
      { pair },
      {
        $set: {
          requester: oid(me),
          addressee: oid(them),
          status: 'blocked',
          blockedBy: oid(me),
          acceptedAt: null,
        },
      },
      { upsert: true },
    );
    res.status(204).end();
  });

  r.delete('/:userId/block', validate({ params: userIdParams }), async (req, res) => {
    const me = uid(req);
    await Friendship.deleteOne({
      pair: pairKey(me, params<{ userId: string }>(req).userId),
      status: 'blocked',
      blockedBy: oid(me),
    });
    res.status(204).end();
  });

  return r;
}
