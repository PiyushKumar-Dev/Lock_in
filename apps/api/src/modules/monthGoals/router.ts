import { Router } from 'express';
import {
  carryInput,
  idParams,
  monthGoalInput,
  monthGoalPatch,
  monthQuery,
  type MonthGoalDto,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { params, uid } from '../../lib/http.js';
import { MonthGoal, type MonthGoalAttrs } from '../../models/MonthGoal.js';
import { assertOwnCategories } from '../categories/service.js';

const MAX_PER_MONTH = 50;
const toDto = (g: MonthGoalAttrs & { _id: unknown }): MonthGoalDto => ({
  id: String(g._id),
  month: g.month,
  title: g.title,
  categoryId: g.categoryId ? String(g.categoryId) : null,
  target: g.target ?? '',
  deadline: g.deadline ?? null,
  status: g.status as MonthGoalDto['status'],
  progress: g.progress,
});

export function monthGoalsRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', validate({ query: monthQuery }), async (req, res) => {
    const { month } = req.validated!.query as { month: string };
    const items = await MonthGoal.find({ userId: uid(req), month })
      .sort({ createdAt: 1 })
      .lean();
    res.json({ items: items.map(toDto) });
  });

  r.post('/', validate({ body: monthGoalInput }), async (req, res) => {
    const userId = uid(req);
    await assertOwnCategories(userId, [req.body.categoryId]);
    if ((await MonthGoal.countDocuments({ userId, month: req.body.month })) >= MAX_PER_MONTH)
      throw badRequest('Too many goals this month');
    const g = await MonthGoal.create({ ...req.body, userId });
    res.status(201).json(toDto(g.toObject()));
  });

  /** Copies unfinished goals (not done or dropped) into another month, progress kept. */
  r.post('/carry', validate({ body: carryInput }), async (req, res) => {
    const userId = uid(req);
    const { from, to } = req.body as { from: string; to: string };
    if (from === to) throw badRequest('Pick a different month');
    const open = await MonthGoal.find({ userId, month: from, status: { $nin: ['done', 'dropped'] } }).lean();
    const existing = new Set(
      (await MonthGoal.find({ userId, month: to }, { title: 1 }).lean()).map((g) => g.title.toLowerCase()),
    );
    const fresh = open.filter((g) => !existing.has(g.title.toLowerCase()));
    const created = await MonthGoal.insertMany(
      fresh.map(({ title, categoryId, target, status, progress }) => ({
        userId,
        month: to,
        title,
        categoryId,
        target,
        status,
        progress,
        deadline: null,
      })),
    );
    res.status(201).json({ items: created.map((g) => toDto(g.toObject())) });
  });

  r.patch('/:id', validate({ params: idParams, body: monthGoalPatch }), async (req, res) => {
    const userId = uid(req);
    if (req.body.categoryId) await assertOwnCategories(userId, [req.body.categoryId]);
    const g = await MonthGoal.findOneAndUpdate(
      { _id: params<{ id: string }>(req).id, userId },
      { $set: req.body },
      { returnDocument: 'after', runValidators: true },
    ).lean();
    if (!g) throw notFound('Goal not found');
    res.json(toDto(g));
  });

  r.delete('/:id', validate({ params: idParams }), async (req, res) => {
    const g = await MonthGoal.findOneAndDelete({ _id: params<{ id: string }>(req).id, userId: uid(req) });
    if (!g) throw notFound('Goal not found');
    res.status(204).end();
  });

  return r;
}
