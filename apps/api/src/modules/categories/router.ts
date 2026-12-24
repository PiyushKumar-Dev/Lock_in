import { Router } from 'express';
import { Types } from 'mongoose';
import {
  categoryInput,
  categoryOrder,
  categoryPagePut,
  categoryPatch,
  idParams,
  MAX_CATEGORIES,
  type CategoryPagePut,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { params, uid } from '../../lib/http.js';
import { Category } from '../../models/Category.js';
import { Day } from '../../models/Day.js';
import { MonthGoal } from '../../models/MonthGoal.js';
import { Template } from '../../models/Template.js';
import { categoryPage, toCategoryDto } from './service.js';

export function categoriesRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', async (req, res) => {
    const items = await Category.find({ userId: uid(req) })
      .sort({ position: 1, createdAt: 1 })
      .lean();
    res.json({ items: items.map(toCategoryDto) });
  });

  r.post('/', validate({ body: categoryInput }), async (req, res) => {
    const count = await Category.countDocuments({ userId: uid(req) });
    if (count >= MAX_CATEGORIES) {
      res
        .status(400)
        .json({ code: 'VALIDATION_ERROR', message: `You can have up to ${MAX_CATEGORIES} categories` });
      return;
    }
    const c = await Category.create({ ...req.body, userId: uid(req), position: count });
    res.status(201).json(toCategoryDto(c));
  });

  /** Your own order for the menu and pickers: every category id, once. */
  r.put('/order', validate({ body: categoryOrder }), async (req, res) => {
    const userId = uid(req);
    const { ids } = req.body as { ids: string[] };
    const own = await Category.find({ userId }, { _id: 1 }).lean();
    const have = new Set(own.map((c) => String(c._id)));
    if (ids.length !== have.size || new Set(ids).size !== ids.length || !ids.every((i) => have.has(i)))
      throw badRequest('ids must list every category exactly once');
    if (ids.length)
      await Category.bulkWrite(
        ids.map((id, position) => ({
          updateOne: { filter: { _id: new Types.ObjectId(id), userId }, update: { $set: { position } } },
        })),
      );
    res.status(204).end();
  });

  r.get('/:id', validate({ params: idParams }), async (req, res) => {
    res.json(await categoryPage(uid(req), params<{ id: string }>(req).id));
  });

  /** Saves the notes and list on a category's page. */
  r.put('/:id/page', validate({ params: idParams, body: categoryPagePut }), async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const { notes, items } = req.body as Required<CategoryPagePut>;
    const ok = await Category.updateOne(
      { _id: id, userId: uid(req) },
      {
        $set: {
          notes,
          items: items
            .filter((i) => i.title)
            .map((i) => ({ _id: new Types.ObjectId(i.id), title: i.title, done: i.done })),
        },
      },
      { runValidators: true },
    );
    if (!ok.matchedCount) throw notFound('Category not found');
    res.json(await categoryPage(uid(req), id));
  });

  r.patch('/:id', validate({ params: idParams, body: categoryPatch }), async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const c = await Category.findOneAndUpdate(
      { _id: id, userId: uid(req) },
      { $set: req.body },
      { returnDocument: 'after', runValidators: true },
    );
    if (!c) throw notFound('Category not found');
    res.json(toCategoryDto(c));
  });

  r.delete('/:id', validate({ params: idParams }), async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const userId = uid(req);
    const c = await Category.findOneAndDelete({ _id: id, userId });
    if (!c) throw notFound('Category not found');
    // Blocks, formats and month goals that used it become "No category".
    await Promise.all([
      MonthGoal.updateMany({ userId, categoryId: c._id }, { $set: { categoryId: null } }),
      Day.updateMany(
        { userId, 'blocks.categoryId': c._id },
        { $set: { 'blocks.$[b].categoryId': null } },
        { arrayFilters: [{ 'b.categoryId': c._id }] },
      ),
      Template.updateMany(
        { userId, 'blocks.categoryId': c._id },
        { $set: { 'blocks.$[b].categoryId': null } },
        { arrayFilters: [{ 'b.categoryId': c._id }] },
      ),
    ]);
    res.status(204).end();
  });

  return r;
}
