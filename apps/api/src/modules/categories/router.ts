import { Router } from 'express';
import { categoryInput, categoryPatch, idParams, type CategoryDto } from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { notFound } from '../../lib/errors.js';
import { params, uid } from '../../lib/http.js';
import { Category } from '../../models/Category.js';
import { Day } from '../../models/Day.js';
import { Template } from '../../models/Template.js';

const MAX_CATEGORIES = 50;

export const toCategoryDto = (c: {
  _id: unknown;
  name: string;
  color: string;
  position: number;
}): CategoryDto => ({
  id: String(c._id),
  name: c.name,
  color: c.color,
  position: c.position,
});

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
    // Blocks and templates that used it become "No category".
    await Promise.all([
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
