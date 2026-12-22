import { Router } from 'express';
import {
  dateParams,
  idParams,
  STARTER_TEMPLATES,
  templateFromDay,
  templateInput,
  templatePatch,
  type TemplateDto,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { params, uid } from '../../lib/http.js';
import { Template } from '../../models/Template.js';
import { Day } from '../../models/Day.js';
import { assertOwnCategories } from '../categories/service.js';

const MAX_TEMPLATES = 30;

type TemplateLike = {
  _id: unknown;
  name: string;
  blocks: Array<{
    title?: string | null;
    categoryId?: unknown;
    plannedMin?: number | null;
    fixedStart?: string | null;
    notes?: string | null;
  }>;
};

export const toTemplateDto = (t: TemplateLike): TemplateDto => ({
  id: String(t._id),
  name: t.name,
  blocks: t.blocks.map((b) => ({
    title: b.title ?? '',
    categoryId: b.categoryId ? String(b.categoryId) : null,
    plannedMin: b.plannedMin ?? null,
    fixedStart: b.fixedStart ?? null,
    notes: b.notes ?? '',
  })),
});

export function templatesRouter() {
  const r = Router();
  r.use(requireAuth);

  /** Generic starter templates (not stored per user). */
  r.get('/starters', (_req, res) => {
    res.json({ items: STARTER_TEMPLATES });
  });

  r.get('/', async (req, res) => {
    const items = await Template.find({ userId: uid(req) })
      .sort({ name: 1 })
      .lean();
    res.json({ items: items.map(toTemplateDto) });
  });

  r.get('/:id', validate({ params: idParams }), async (req, res) => {
    const t = await Template.findOne({ _id: params<{ id: string }>(req).id, userId: uid(req) }).lean();
    if (!t) throw notFound('Template not found');
    res.json(toTemplateDto(t));
  });

  r.post('/', validate({ body: templateInput }), async (req, res) => {
    const userId = uid(req);
    if ((await Template.countDocuments({ userId })) >= MAX_TEMPLATES)
      throw badRequest(`You can have up to ${MAX_TEMPLATES} templates`);
    await assertOwnCategories(
      userId,
      req.body.blocks.map((b: { categoryId: string | null }) => b.categoryId),
    );
    const t = await Template.create({ ...req.body, userId });
    res.status(201).json(toTemplateDto(t));
  });

  /** Save a day's blocks as a reusable template. */
  r.post('/from-day/:date', validate({ params: dateParams, body: templateFromDay }), async (req, res) => {
    const userId = uid(req);
    const day = await Day.findOne({ userId, date: params<{ date: string }>(req).date }).lean();
    if (!day?.blocks.length) throw badRequest('That day has no blocks to save');
    if ((await Template.countDocuments({ userId })) >= MAX_TEMPLATES)
      throw badRequest(`You can have up to ${MAX_TEMPLATES} templates`);
    const blocks = [...day.blocks]
      .sort((a, b) => a.position - b.position)
      .map((b) => ({
        title: b.title,
        categoryId: b.categoryId,
        plannedMin: b.plannedMin,
        fixedStart: b.fixedStart,
        notes: b.notes,
      }));
    const t = await Template.create({ userId, name: req.body.name, blocks });
    res.status(201).json(toTemplateDto(t));
  });

  r.patch('/:id', validate({ params: idParams, body: templatePatch }), async (req, res) => {
    const userId = uid(req);
    if (req.body.blocks)
      await assertOwnCategories(
        userId,
        req.body.blocks.map((b: { categoryId: string | null }) => b.categoryId),
      );
    const t = await Template.findOneAndUpdate(
      { _id: params<{ id: string }>(req).id, userId },
      { $set: req.body },
      { returnDocument: 'after', runValidators: true },
    );
    if (!t) throw notFound('Template not found');
    res.json(toTemplateDto(t));
  });

  r.delete('/:id', validate({ params: idParams }), async (req, res) => {
    const t = await Template.findOneAndDelete({ _id: params<{ id: string }>(req).id, userId: uid(req) });
    if (!t) throw notFound('Template not found');
    res.status(204).end();
  });

  return r;
}
