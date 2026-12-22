import { Router } from 'express';
import { Types } from 'mongoose';
import {
  markReadInput,
  notificationsQuery,
  type NotificationDto,
  type NotificationType,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest } from '../../lib/errors.js';
import { uid } from '../../lib/http.js';
import { Notification } from '../../models/Activity.js';
import { User } from '../../models/User.js';
import { CARD_FIELDS, oid, toCard } from '../social/access.js';

const PAGE = 30;

export function notificationsRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', validate({ query: notificationsQuery }), async (req, res) => {
    const me = oid(uid(req));
    const { cursor } = req.validated!.query as { cursor?: string };
    if (cursor && !/^[a-f0-9]{24}$/.test(cursor)) throw badRequest('Bad cursor');
    const rows = await Notification.find({
      userId: me,
      ...(cursor ? { _id: { $lt: new Types.ObjectId(cursor) } } : {}),
    })
      .sort({ _id: -1 })
      .limit(PAGE + 1)
      .lean();
    const page = rows.slice(0, PAGE);
    const actors = new Map(
      (await User.find({ _id: { $in: page.map((n) => n.actorId).filter(Boolean) } }, CARD_FIELDS).lean()).map(
        (u) => [String(u._id), toCard(u)],
      ),
    );
    const items: NotificationDto[] = page.map((n) => ({
      id: String(n._id),
      type: n.type as NotificationType,
      actor: n.actorId ? (actors.get(String(n.actorId)) ?? null) : null,
      payload: (n.payload ?? {}) as NotificationDto['payload'],
      read: n.read,
      createdAt: (n as unknown as { createdAt: Date }).createdAt.toISOString(),
    }));
    res.json({ items, nextCursor: rows.length > PAGE ? String(page.at(-1)!._id) : null });
  });

  r.get('/unread-count', async (req, res) => {
    res.json({ count: await Notification.countDocuments({ userId: oid(uid(req)), read: false }) });
  });

  r.post('/read', validate({ body: markReadInput }), async (req, res) => {
    const me = oid(uid(req));
    const { ids, all } = req.body as { ids?: string[]; all?: boolean };
    await Notification.updateMany(
      { userId: me, read: false, ...(all ? {} : { _id: { $in: ids!.map((i) => oid(i)) } }) },
      { $set: { read: true } },
    );
    res.status(204).end();
  });

  return r;
}
