import { randomInt } from 'node:crypto';
import { Router } from 'express';
import {
  groupInput,
  groupMemberParams,
  groupPatch,
  idParams,
  inviteParams,
  makeInviteCode,
  MAX_GROUP_MEMBERS,
  MAX_GROUPS_PER_USER,
  type GroupDetailDto,
  type GroupDto,
  type GroupInviteDto,
  type GroupRole,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AppError, badRequest, forbidden, notFound } from '../../lib/errors.js';
import { params, uid } from '../../lib/http.js';
import { Group } from '../../models/Group.js';
import { User } from '../../models/User.js';
import { CARD_FIELDS, oid, toCard } from './access.js';
import { addEvent, notify } from '../activity/service.js';

type GroupLean = Awaited<ReturnType<typeof loadMembership>>;

const cryptoRand = () => randomInt(0, 1_000_000) / 1_000_000;

/** A new code that no other group uses (retries on the rare clash). */
async function freshCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = makeInviteCode(cryptoRand);
    if (!(await Group.exists({ inviteCode: code }))) return code;
  }
  throw new Error('Could not make a unique invite code');
}

const roleOf = (g: { members: Array<{ userId: unknown; role?: string | null }> }, me: string) =>
  (g.members.find((m) => String(m.userId) === me)?.role ?? 'member') as GroupRole;

function toDto(g: NonNullable<GroupLean>, me: string): GroupDto {
  return {
    id: String(g._id),
    name: g.name,
    description: g.description ?? '',
    role: roleOf(g, me),
    memberCount: g.members.length,
    inviteCode: g.inviteCode,
    createdAt: (g as unknown as { createdAt: Date }).createdAt.toISOString(),
  };
}

/** The group, only if you're in it (anyone else gets 404, so groups can't be discovered by id). */
async function loadMembership(groupId: string, me: string) {
  const g = await Group.findOne({ _id: groupId, 'members.userId': oid(me) }).lean();
  if (!g) throw notFound('Group not found');
  return g;
}

async function loadAsOwner(groupId: string, me: string) {
  const g = await loadMembership(groupId, me);
  if (String(g.ownerId) !== me) throw forbidden('Only the group owner can do that');
  return g;
}

async function detail(g: NonNullable<GroupLean>, me: string): Promise<GroupDetailDto> {
  const users = new Map(
    (await User.find({ _id: { $in: g.members.map((m) => m.userId) } }, CARD_FIELDS).lean()).map((u) => [
      String(u._id),
      u,
    ]),
  );
  return {
    ...toDto(g, me),
    members: g.members
      .flatMap((m) => {
        const u = users.get(String(m.userId));
        return u
          ? [
              {
                user: toCard(u),
                role: (m.role ?? 'member') as GroupRole,
                joinedAt: m.joinedAt!.toISOString(),
              },
            ]
          : [];
      })
      .sort((a, b) =>
        a.role === b.role ? a.joinedAt.localeCompare(b.joinedAt) : a.role === 'owner' ? -1 : 1,
      ),
  };
}

/**
 * Removes someone from a group. If the owner leaves, the longest-standing member becomes owner;
 * if nobody is left, the group is deleted. Also used when an account is deleted.
 */
export async function removeFromGroup(groupId: unknown, userId: string) {
  // Read, decide, then write only if the member list is still exactly what we read (someone may have
  // joined or left meanwhile); otherwise read again. A few tries is plenty for a 50-person group.
  for (let attempt = 0; attempt < 5; attempt++) {
    const g = await Group.findById(groupId).lean();
    if (!g || !g.members.some((m) => String(m.userId) === userId)) return;
    const unchanged = {
      _id: g._id,
      members: { $size: g.members.length },
      'members.userId': { $all: g.members.map((m) => m.userId) },
    };
    const rest = g.members.filter((m) => String(m.userId) !== userId);
    if (rest.length === 0) {
      if ((await Group.deleteOne(unchanged)).deletedCount) return;
      continue;
    }
    let ownerId = g.ownerId;
    if (String(g.ownerId) === userId) {
      const next = [...rest].sort((a, b) => a.joinedAt!.getTime() - b.joinedAt!.getTime())[0]!;
      ownerId = next.userId;
    }
    const members = rest.map((m) => ({
      ...m,
      role: String(m.userId) === String(ownerId) ? 'owner' : 'member',
    }));
    if ((await Group.updateOne(unchanged, { $set: { members, ownerId } })).modifiedCount) return;
  }
  throw new AppError(409, 'CONFLICT', 'The group changed while we were updating it. Please try again.');
}

export function groupsRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', async (req, res) => {
    const me = uid(req);
    const groups = await Group.find({ 'members.userId': oid(me) })
      .sort({ name: 1 })
      .lean();
    res.json({ items: groups.map((g) => toDto(g, me)) });
  });

  r.post('/', validate({ body: groupInput }), async (req, res) => {
    const me = uid(req);
    if ((await Group.countDocuments({ 'members.userId': oid(me) })) >= MAX_GROUPS_PER_USER)
      throw badRequest(`You can be in at most ${MAX_GROUPS_PER_USER} groups`);
    const g = await Group.create({
      ...req.body,
      ownerId: me,
      inviteCode: await freshCode(),
      members: [{ userId: me, role: 'owner' }],
    });
    res.status(201).json(await detail(g.toObject(), me));
  });

  /** Preview an invite before joining: name, size, whether there's room. */
  r.get('/invite/:code', validate({ params: inviteParams }), async (req, res) => {
    const me = uid(req);
    const g = await Group.findOne({ inviteCode: params<{ code: string }>(req).code }).lean();
    if (!g) throw notFound('That invite code does not work. Ask for a new one.');
    const dto: GroupInviteDto = {
      id: String(g._id),
      name: g.name,
      description: g.description ?? '',
      memberCount: g.members.length,
      full: g.members.length >= MAX_GROUP_MEMBERS,
      alreadyMember: g.members.some((m) => String(m.userId) === me),
    };
    res.json(dto);
  });

  r.post('/join/:code', validate({ params: inviteParams }), async (req, res) => {
    const me = uid(req);
    const code = params<{ code: string }>(req).code;
    const g = await Group.findOne({ inviteCode: code }).lean();
    if (!g) throw notFound('That invite code does not work. Ask for a new one.');
    if (g.members.some((m) => String(m.userId) === me)) return res.json(await detail(g, me));
    if ((await Group.countDocuments({ 'members.userId': oid(me) })) >= MAX_GROUPS_PER_USER)
      throw badRequest(`You can be in at most ${MAX_GROUPS_PER_USER} groups`);
    // Atomic: only adds you if the group still has room and you're not already in it.
    const joined = await Group.findOneAndUpdate(
      {
        _id: g._id,
        inviteCode: code,
        'members.userId': { $ne: oid(me) },
        [`members.${MAX_GROUP_MEMBERS - 1}`]: { $exists: false },
      },
      { $push: { members: { userId: oid(me), role: 'member', joinedAt: new Date() } } },
      { returnDocument: 'after' },
    ).lean();
    if (!joined) throw badRequest(`This group is full (${MAX_GROUP_MEMBERS} people)`);
    const payload = { groupId: String(joined._id), groupName: joined.name };
    await Promise.all([
      addEvent(me, 'group_join', payload, {
        groupId: String(joined._id),
        dedupeKey: `join:${String(joined._id)}:${me}`,
      }),
      notify(String(joined.ownerId), 'group_join', {
        actorId: me,
        payload,
        dedupeKey: `join:${String(joined._id)}:${me}`,
      }),
    ]);
    res.status(201).json(await detail(joined, me));
  });

  r.get('/:id', validate({ params: idParams }), async (req, res) => {
    const me = uid(req);
    res.json(await detail(await loadMembership(params<{ id: string }>(req).id, me), me));
  });

  r.patch('/:id', validate({ params: idParams, body: groupPatch }), async (req, res) => {
    const me = uid(req);
    const g = await loadAsOwner(params<{ id: string }>(req).id, me);
    const updated = await Group.findByIdAndUpdate(
      g._id,
      { $set: req.body },
      { returnDocument: 'after', runValidators: true },
    ).lean();
    res.json(await detail(updated!, me));
  });

  r.delete('/:id', validate({ params: idParams }), async (req, res) => {
    const g = await loadAsOwner(params<{ id: string }>(req).id, uid(req));
    await Group.deleteOne({ _id: g._id });
    res.status(204).end();
  });

  /** New invite code; the old link stops working. */
  r.post('/:id/invite-code/rotate', validate({ params: idParams }), async (req, res) => {
    const me = uid(req);
    const g = await loadAsOwner(params<{ id: string }>(req).id, me);
    const updated = await Group.findByIdAndUpdate(
      g._id,
      { $set: { inviteCode: await freshCode() } },
      { returnDocument: 'after' },
    ).lean();
    res.json(await detail(updated!, me));
  });

  r.post('/:id/leave', validate({ params: idParams }), async (req, res) => {
    const me = uid(req);
    const g = await loadMembership(params<{ id: string }>(req).id, me);
    await removeFromGroup(g._id, me);
    res.status(204).end();
  });

  r.delete('/:id/members/:userId', validate({ params: groupMemberParams }), async (req, res) => {
    const me = uid(req);
    const { id, userId } = params<{ id: string; userId: string }>(req);
    const g = await loadAsOwner(id, me);
    if (userId === me) throw badRequest('Use "Leave group" to leave your own group');
    if (!g.members.some((m) => String(m.userId) === userId)) throw notFound('Not a member');
    // New invite code too, so the removed person can't simply rejoin with the old link.
    await Group.updateOne(
      { _id: g._id },
      { $pull: { members: { userId: oid(userId) } }, $set: { inviteCode: await freshCode() } },
    );
    res.json(await detail((await Group.findById(g._id).lean())!, me));
  });

  /** Hand the group to another member; you stay in it as a member. */
  r.post('/:id/members/:userId/make-owner', validate({ params: groupMemberParams }), async (req, res) => {
    const me = uid(req);
    const { id, userId } = params<{ id: string; userId: string }>(req);
    const g = await Group.findById(id);
    if (!g || !g.members.some((m) => String(m.userId) === me)) throw notFound('Group not found');
    if (String(g.ownerId) !== me) throw forbidden('Only the group owner can do that');
    const next = g.members.find((m) => String(m.userId) === userId);
    if (!next) throw notFound('Not a member');
    for (const m of g.members) m.role = String(m.userId) === userId ? 'owner' : 'member';
    g.ownerId = next.userId;
    await g.save();
    res.json(await detail(g.toObject(), me));
  });

  return r;
}
