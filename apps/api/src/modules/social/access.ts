import { Types } from 'mongoose';
import {
  DEFAULT_LOCK,
  type LockId,
  type PrivacySettings,
  type Relation,
  type UserCardDto,
} from '@lockin/shared';
import { Friendship, pairKey } from '../../models/Friendship.js';

/**
 * Who may see what. Every social route asks these helpers, so the privacy rules live in one place:
 *
 * - Blocking either way hides each person from the other completely (404, as if they didn't exist).
 * - "public" profiles: any signed-in person sees the stats the owner chose to show.
 * - "friends" profiles: only accepted friends see stats; others see just the name and picture,
 *   so they can still send a friend request.
 * - "private" profiles: nobody else sees any progress, friends included. They don't appear in search or on
 *   other people's leaderboards and can't be sent a request (they can still send requests themselves).
 *   Accepted friends can still open the page, but see only the name and picture.
 */

export const oid = (id: string) => new Types.ObjectId(id);

type CardSource = {
  _id: unknown;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  settings?: { lock?: string | null } | null;
};
export const toCard = (u: CardSource): UserCardDto => ({
  id: String(u._id),
  username: u.username,
  displayName: u.displayName,
  avatarUrl: u.avatarUrl ?? null,
  lock: (u.settings?.lock as LockId | undefined) ?? DEFAULT_LOCK,
});
export const CARD_FIELDS = { username: 1, displayName: 1, avatarUrl: 1, 'settings.lock': 1 } as const;

export interface Link {
  relation: Relation;
  requestId: string | null;
  /** The other person blocked the viewer (the viewer must not learn this; routes answer 404). */
  blockedByOther: boolean;
}

/** How `viewer` relates to `target`. */
export async function linkBetween(viewer: string, target: string): Promise<Link> {
  if (viewer === target) return { relation: 'self', requestId: null, blockedByOther: false };
  return linkFrom(await Friendship.findOne({ pair: pairKey(viewer, target) }).lean(), viewer);
}

/** The same for several people at once, by their id. People you have no history with are left out. */
export async function linksTo(viewer: string, targets: Types.ObjectId[]): Promise<Map<string, Link>> {
  const rows = await Friendship.find({
    pair: { $in: targets.map((t) => pairKey(viewer, String(t))) },
  }).lean();
  return new Map(
    rows.map((f) => [
      String(f.requester) === viewer ? String(f.addressee) : String(f.requester),
      linkFrom(f, viewer),
    ]),
  );
}

type Row = { _id: unknown; requester: unknown; status: string; blockedBy?: unknown };
function linkFrom(f: Row | null, viewer: string): Link {
  if (!f || f.status === 'declined') return { relation: 'none', requestId: null, blockedByOther: false };
  if (f.status === 'blocked') {
    const mine = String(f.blockedBy) === viewer;
    return { relation: mine ? 'blocked' : 'none', requestId: null, blockedByOther: !mine };
  }
  if (f.status === 'accepted') return { relation: 'friends', requestId: null, blockedByOther: false };
  const sent = String(f.requester) === viewer;
  return {
    relation: sent ? 'request_sent' : 'request_received',
    requestId: String(f._id),
    blockedByOther: false,
  };
}

/** May this viewer see the profile page at all (even just the name)? */
export function canOpenProfile(visibility: PrivacySettings['profile'], link: Link) {
  if (link.relation === 'self') return true;
  if (link.blockedByOther) return false;
  if (visibility === 'private') return link.relation === 'friends';
  return true;
}

/** May this viewer see the numbers the owner chose to share? */
export function canSeeStats(visibility: PrivacySettings['profile'], link: Link) {
  if (link.relation === 'self') return true;
  if (link.blockedByOther || link.relation === 'blocked') return false;
  if (visibility === 'private') return false;
  if (visibility === 'public') return true;
  return link.relation === 'friends';
}

/** Ids of everyone you've blocked or who has blocked you. */
export async function blockedIds(userId: string): Promise<Types.ObjectId[]> {
  const me = oid(userId);
  const rows = await Friendship.find(
    { status: 'blocked', $or: [{ requester: me }, { addressee: me }] },
    { requester: 1, addressee: 1 },
  ).lean();
  return rows.map((r) => (String(r.requester) === userId ? r.addressee : r.requester));
}

/** Ids of your accepted friends. */
export async function friendIds(userId: string): Promise<Types.ObjectId[]> {
  const me = oid(userId);
  const rows = await Friendship.find(
    { status: 'accepted', $or: [{ requester: me }, { addressee: me }] },
    { requester: 1, addressee: 1 },
  ).lean();
  return rows.map((r) => (String(r.requester) === userId ? r.addressee : r.requester));
}
