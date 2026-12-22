import { Router } from 'express';
import { Types } from 'mongoose';
import { mondayOf, mondayParams, weekPut, type WeekDto } from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest } from '../../lib/errors.js';
import { params, uid } from '../../lib/http.js';
import { WeekPlan } from '../../models/WeekPlan.js';

type Item = { _id: unknown; title?: string | null; done?: boolean | null };
const item = (i: Item) => ({ id: String(i._id), title: i.title ?? '', done: Boolean(i.done) });
type Stored = { goals?: Item[]; items?: Array<Item & { day: number }> } | null | undefined;
const toDto = (monday: string, w: Stored): WeekDto => ({
  monday,
  goals: (w?.goals ?? []).map(item),
  days: Array.from({ length: 7 }, (_, i) => (w?.items ?? []).filter((x) => x.day === i).map(item)),
});

function mondayOnly(m: string) {
  if (mondayOf(m) !== m) throw badRequest('Weeks start on Monday', { monday: `Use ${mondayOf(m)}` });
}

const withIds = (xs: Array<{ id?: string; title: string; done: boolean }>) =>
  xs.map((x) => ({
    _id: x.id ? new Types.ObjectId(x.id) : new Types.ObjectId(),
    title: x.title,
    done: x.done,
  }));

export function weeksRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/:monday', validate({ params: mondayParams }), async (req, res) => {
    const { monday } = params<{ monday: string }>(req);
    mondayOnly(monday);
    res.json(toDto(monday, (await WeekPlan.findOne({ userId: uid(req), monday }).lean()) as Stored));
  });

  r.put('/:monday', validate({ params: mondayParams, body: weekPut }), async (req, res) => {
    const { monday } = params<{ monday: string }>(req);
    mondayOnly(monday);
    const w = await WeekPlan.findOneAndUpdate(
      { userId: uid(req), monday },
      {
        $set: {
          goals: withIds(req.body.goals),
          items: (req.body.days as Parameters<typeof withIds>[0][]).flatMap((xs, day) =>
            withIds(xs).map((x) => ({ ...x, day })),
          ),
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true },
    ).lean();
    res.json(toDto(monday, w as Stored));
  });

  return r;
}
