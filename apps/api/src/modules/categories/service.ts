import { Types } from 'mongoose';
import { Category } from '../../models/Category.js';
import { badRequest } from '../../lib/errors.js';

/** Throws unless every given category id belongs to the user (no borrowing other people's categories). */
export async function assertOwnCategories(userId: string, ids: Array<string | null | undefined>) {
  const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!unique.length) return;
  const n = await Category.countDocuments({ userId, _id: { $in: unique.map((i) => new Types.ObjectId(i)) } });
  if (n !== unique.length) throw badRequest('Unknown category', { categoryId: 'Unknown category' });
}

/** Finds categories by name (case-insensitive) or creates them. Returns name → id. */
export async function ensureCategories(userId: string, wanted: Array<{ name: string; color: string }>) {
  const existing = await Category.find({ userId }).collation({ locale: 'en', strength: 2 }).lean();
  const byName = new Map(existing.map((c) => [c.name.toLowerCase(), String(c._id)]));
  let position = existing.length;
  for (const w of wanted) {
    if (byName.has(w.name.toLowerCase())) continue;
    const c = await Category.create({ userId, name: w.name, color: w.color, position: position++ });
    byName.set(w.name.toLowerCase(), String(c._id));
  }
  return byName;
}
