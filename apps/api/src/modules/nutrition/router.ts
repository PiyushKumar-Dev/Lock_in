import { Router } from 'express';
import { Types } from 'mongoose';
import {
  dateParams,
  dietPut,
  foodInput,
  foodPatch,
  healthRangeQuery,
  idParams,
  sumBy,
  type DietDayDto,
  type DietStatDto,
  type FoodDto,
  type Meal,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { assertRange, params, uid } from '../../lib/http.js';
import { DietDay, Food } from '../../models/Health.js';

const MAX_FOODS = 200;

type FoodLike = { _id: unknown; name: string; protein?: number | null; kcal?: number | null };
const toFood = (f: FoodLike): FoodDto => ({
  id: String(f._id),
  name: f.name,
  protein: f.protein ?? 0,
  kcal: f.kcal ?? 0,
});

type EntryLike = {
  _id: unknown;
  meal?: string | null;
  name?: string | null;
  protein?: number | null;
  kcal?: number | null;
};
type DietLike = { water?: number | null; entries?: EntryLike[] } | null | undefined;
export function toDietDay(date: string, d: DietLike): DietDayDto {
  const entries = (d?.entries ?? []).map((e) => ({
    id: String(e._id),
    meal: (e.meal ?? 'Other') as Meal,
    name: e.name ?? '',
    protein: e.protein ?? null,
    kcal: e.kcal ?? null,
  }));
  return {
    date,
    water: d?.water ?? null,
    entries,
    protein: sumBy(entries, (e) => e.protein),
    kcal: sumBy(entries, (e) => e.kcal),
  };
}

/** /foods: your quick-add food list. */
export function foodsRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', async (req, res) => {
    const items = await Food.find({ userId: uid(req) })
      .sort({ name: 1 })
      .collation({ locale: 'en' })
      .lean();
    res.json({ items: items.map(toFood) });
  });

  r.post('/', validate({ body: foodInput }), async (req, res) => {
    if ((await Food.countDocuments({ userId: uid(req) })) >= MAX_FOODS)
      throw badRequest(`You can keep up to ${MAX_FOODS} foods`);
    const f = await Food.create({ ...req.body, userId: uid(req) });
    res.status(201).json(toFood(f));
  });

  r.patch('/:id', validate({ params: idParams, body: foodPatch }), async (req, res) => {
    const f = await Food.findOneAndUpdate(
      { _id: params<{ id: string }>(req).id, userId: uid(req) },
      { $set: req.body },
      { returnDocument: 'after', runValidators: true },
    ).lean();
    if (!f) throw notFound('Food not found');
    res.json(toFood(f));
  });

  r.delete('/:id', validate({ params: idParams }), async (req, res) => {
    const f = await Food.findOneAndDelete({ _id: params<{ id: string }>(req).id, userId: uid(req) });
    if (!f) throw notFound('Food not found');
    res.status(204).end();
  });

  return r;
}

/** /diet: what you ate and drank, one document per date. */
export function dietRouter() {
  const r = Router();
  r.use(requireAuth);

  /** Daily totals for a range (for the 7-day protein chart). Days with nothing logged are left out. */
  r.get('/', validate({ query: healthRangeQuery }), async (req, res) => {
    const { from, to } = req.validated!.query as { from: string; to: string };
    assertRange(from, to);
    const rows = await DietDay.find({ userId: uid(req), date: { $gte: from, $lte: to } })
      .sort({ date: 1 })
      .lean();
    const items: DietStatDto[] = rows.map((d) => {
      const day = toDietDay(d.date, d as DietLike);
      return { date: d.date, protein: day.protein, kcal: day.kcal, water: day.water };
    });
    res.json({ items });
  });

  r.get('/:date', validate({ params: dateParams }), async (req, res) => {
    const { date } = params<{ date: string }>(req);
    res.json(toDietDay(date, (await DietDay.findOne({ userId: uid(req), date }).lean()) as DietLike));
  });

  r.put('/:date', validate({ params: dateParams, body: dietPut }), async (req, res) => {
    const { date } = params<{ date: string }>(req);
    const body = req.body as {
      water: number | null;
      entries: Array<{ id?: string } & Record<string, unknown>>;
    };
    const entries = body.entries.map(({ id, ...e }) => ({
      ...e,
      _id: id ? new Types.ObjectId(id) : new Types.ObjectId(),
    }));
    const d = await DietDay.findOneAndUpdate(
      { userId: uid(req), date },
      { $set: { water: body.water, entries } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    ).lean();
    res.json(toDietDay(date, d as DietLike));
  });

  return r;
}
