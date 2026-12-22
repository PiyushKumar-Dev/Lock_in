import { Router } from 'express';
import { Types } from 'mongoose';
import {
  bodyPut,
  dateParams,
  healthRangeQuery,
  idParams,
  routineInput,
  routinePatch,
  workoutPut,
  type BodyDto,
  type RoutineDto,
  type WorkoutDayDto,
  type WorkoutStatDto,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { assertRange, params, uid } from '../../lib/http.js';
import { BodyMeasurement, Routine, WorkoutDay } from '../../models/Health.js';

const MAX_ROUTINES = 50;

const withIds = <T extends { id?: string }>(xs: T[]) =>
  xs.map(({ id, ...x }) => ({ ...x, _id: id ? new Types.ObjectId(id) : new Types.ObjectId() }));

type ItemLike = { _id: unknown; name?: string | null; detail?: string | null };
const item = (i: ItemLike) => ({ id: String(i._id), name: i.name ?? '', detail: i.detail ?? '' });
const toRoutine = (r: { _id: unknown; name: string; items?: ItemLike[] }): RoutineDto => ({
  id: String(r._id),
  name: r.name,
  items: (r.items ?? []).map(item),
});

type EntryLike = ItemLike & { minutes?: number | null; done?: boolean | null };
type WorkoutLike = { entries?: EntryLike[] } | null | undefined;
export const toWorkoutDay = (date: string, w: WorkoutLike): WorkoutDayDto => ({
  date,
  entries: (w?.entries ?? []).map((e) => ({ ...item(e), minutes: e.minutes ?? null, done: Boolean(e.done) })),
});

const toBody = (b: { date: string; waist?: number | null; weight?: number | null }): BodyDto => ({
  date: b.date,
  waist: b.waist ?? null,
  weight: b.weight ?? null,
});

/** /routines: reusable exercise lists. */
export function routinesRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', async (req, res) => {
    const items = await Routine.find({ userId: uid(req) })
      .sort({ createdAt: 1 })
      .lean();
    res.json({ items: items.map(toRoutine) });
  });

  r.post('/', validate({ body: routineInput }), async (req, res) => {
    if ((await Routine.countDocuments({ userId: uid(req) })) >= MAX_ROUTINES)
      throw badRequest(`You can keep up to ${MAX_ROUTINES} routines`);
    const x = await Routine.create({ userId: uid(req), name: req.body.name, items: withIds(req.body.items) });
    res.status(201).json(toRoutine(x));
  });

  r.patch('/:id', validate({ params: idParams, body: routinePatch }), async (req, res) => {
    const set: Record<string, unknown> = {};
    if (req.body.name !== undefined) set.name = req.body.name;
    if (req.body.items !== undefined) set.items = withIds(req.body.items);
    const x = await Routine.findOneAndUpdate(
      { _id: params<{ id: string }>(req).id, userId: uid(req) },
      { $set: set },
      { returnDocument: 'after', runValidators: true },
    ).lean();
    if (!x) throw notFound('Routine not found');
    res.json(toRoutine(x));
  });

  r.delete('/:id', validate({ params: idParams }), async (req, res) => {
    const x = await Routine.findOneAndDelete({ _id: params<{ id: string }>(req).id, userId: uid(req) });
    if (!x) throw notFound('Routine not found');
    res.status(204).end();
  });

  return r;
}

/** /workouts: one document per date. */
export function workoutsRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', validate({ query: healthRangeQuery }), async (req, res) => {
    const { from, to } = req.validated!.query as { from: string; to: string };
    assertRange(from, to);
    const rows = await WorkoutDay.find({ userId: uid(req), date: { $gte: from, $lte: to } })
      .sort({ date: 1 })
      .lean();
    const items: WorkoutStatDto[] = rows.map((w) => {
      const done = w.entries.filter((e) => e.done);
      return {
        date: w.date,
        done: done.length,
        total: w.entries.length,
        minutes: done.reduce((a, e) => a + (e.minutes ?? 0), 0),
      };
    });
    res.json({ items });
  });

  r.get('/:date', validate({ params: dateParams }), async (req, res) => {
    const { date } = params<{ date: string }>(req);
    res.json(
      toWorkoutDay(date, (await WorkoutDay.findOne({ userId: uid(req), date }).lean()) as WorkoutLike),
    );
  });

  r.put('/:date', validate({ params: dateParams, body: workoutPut }), async (req, res) => {
    const { date } = params<{ date: string }>(req);
    const w = await WorkoutDay.findOneAndUpdate(
      { userId: uid(req), date },
      { $set: { entries: withIds(req.body.entries) } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    ).lean();
    res.json(toWorkoutDay(date, w as WorkoutLike));
  });

  return r;
}

/** /body: waist and weight, at most one row per date. */
export function bodyRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', validate({ query: healthRangeQuery }), async (req, res) => {
    const { from, to } = req.validated!.query as { from: string; to: string };
    assertRange(from, to, 3700);
    const rows = await BodyMeasurement.find({ userId: uid(req), date: { $gte: from, $lte: to } })
      .sort({ date: 1 })
      .lean();
    res.json({ items: rows.map(toBody) });
  });

  r.put('/:date', validate({ params: dateParams, body: bodyPut }), async (req, res) => {
    const { date } = params<{ date: string }>(req);
    const b = await BodyMeasurement.findOneAndUpdate(
      { userId: uid(req), date },
      { $set: req.body },
      { upsert: true, returnDocument: 'after', runValidators: true },
    ).lean();
    res.json(toBody(b));
  });

  r.delete('/:date', validate({ params: dateParams }), async (req, res) => {
    const b = await BodyMeasurement.findOneAndDelete({
      userId: uid(req),
      date: params<{ date: string }>(req).date,
    });
    if (!b) throw notFound('No measurement on that date');
    res.status(204).end();
  });

  return r;
}
