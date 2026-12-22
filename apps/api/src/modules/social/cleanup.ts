import { Friendship } from '../../models/Friendship.js';
import { Group } from '../../models/Group.js';
import { ActivityEvent, Notification, Reaction } from '../../models/Activity.js';
import { oid } from './access.js';
import { removeFromGroup } from './groupsRouter.js';

/** Removes a deleted account from everyone else's world: friendships, requests, blocks and groups. */
export async function removeSocial(userId: string) {
  const id = oid(userId);
  await Friendship.deleteMany({ $or: [{ requester: id }, { addressee: id }] });
  const events = await ActivityEvent.find({ userId: id }, { _id: 1 }).lean();
  await Promise.all([
    Reaction.deleteMany({ $or: [{ userId: id }, { eventId: { $in: events.map((e) => e._id) } }] }),
    ActivityEvent.deleteMany({ userId: id }),
    Notification.deleteMany({ $or: [{ userId: id }, { actorId: id }] }),
  ]);
  const groups = await Group.find({ 'members.userId': id }, { _id: 1 }).lean();
  for (const g of groups) await removeFromGroup(g._id, userId);
}

/** Your friends and groups, for "Download your data". */
export async function exportSocial(userId: string) {
  const id = oid(userId);
  const [events, notifications] = await Promise.all([
    ActivityEvent.find({ userId: id }, { userId: 0, __v: 0 }).lean(),
    Notification.find({ userId: id }, { userId: 0, __v: 0 }).lean(),
  ]);
  const [friendships, groups] = await Promise.all([
    Friendship.find({ $or: [{ requester: id }, { addressee: id }] }, { pair: 0, __v: 0 }).lean(),
    Group.find(
      { 'members.userId': id },
      { name: 1, description: 1, ownerId: 1, members: 1, createdAt: 1 },
    ).lean(),
  ]);
  return {
    feedEvents: events.map(({ _id, ...e }) => ({ id: String(_id), ...e })),
    notifications: notifications.map(({ _id, ...n }) => ({ id: String(_id), ...n })),
    friendships: friendships.map(({ _id, ...f }) => ({ id: String(_id), ...f })),
    groups: groups.map((g) => ({
      id: String(g._id),
      name: g.name,
      description: g.description,
      youOwnIt: String(g.ownerId) === userId,
      memberCount: g.members.length,
    })),
  };
}
