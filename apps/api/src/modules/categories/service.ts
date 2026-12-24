import { Types } from 'mongoose';
import {
  addDays,
  mondayOf,
  nowIn,
  spentMin,
  type CategoryDto,
  type CategoryPageDto,
  type CategorySessionDto,
} from '@lockin/shared';
import { Category } from '../../models/Category.js';
import { Day } from '../../models/Day.js';
import { User } from '../../models/User.js';
import { badRequest, notFound } from '../../lib/errors.js';

/** Throws unless every given category id belongs to the user (no borrowing other people's categories). */
export async function assertOwnCategories(userId: string, ids: Array<string | null | undefined>) {
  const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!unique.length) return;
  const n = await Category.countDocuments({ userId, _id: { $in: unique.map((i) => new Types.ObjectId(i)) } });
  if (n !== unique.length) throw badRequest('Unknown category', { categoryId: 'Unknown category' });
}

export interface WantedCategory {
  name: string;
  color: string;
  icon?: string;
  inSidebar?: boolean;
}

/** Finds categories by name (case-insensitive) or creates them. Returns name → id. */
export async function ensureCategories(userId: string, wanted: WantedCategory[]) {
  const existing = await Category.find({ userId }).collation({ locale: 'en', strength: 2 }).lean();
  const byName = new Map(existing.map((c) => [c.name.toLowerCase(), String(c._id)]));
  let position = existing.length;
  for (const w of wanted) {
    if (byName.has(w.name.toLowerCase())) continue;
    const c = await Category.create({ ...w, userId, position: position++ });
    byName.set(w.name.toLowerCase(), String(c._id));
  }
  return byName;
}

/** `icon` and `inSidebar` are missing on categories saved before they existed. */
export const toCategoryDto = (c: {
  _id: unknown;
  name: string;
  color: string;
  icon?: string | null;
  inSidebar?: boolean | null;
  position: number;
}): CategoryDto => ({
  id: String(c._id),
  name: c.name,
  color: c.color,
  icon: c.icon ?? '',
  inSidebar: c.inSidebar ?? false,
  position: c.position,
});

const RECENT = 20;

/** A category's page: its notes and list, plus the time its blocks add up to. */
export async function categoryPage(userId: string, id: string): Promise<CategoryPageDto> {
  const [c, user] = await Promise.all([
    Category.findOne({ _id: id, userId }).lean(),
    User.findById(userId, { timezone: 1 }).lean(),
  ]);
  if (!c || !user) throw notFound('Category not found');
  const today = nowIn(user.timezone).date;
  const days = await Day.find(
    { userId, date: { $lte: today }, 'blocks.categoryId': c._id },
    { date: 1, blocks: 1 },
  )
    .sort({ date: -1 })
    .lean();
  const monday = mondayOf(today);
  const monthAgo = addDays(today, -29);
  const time = { week: 0, month: 0, total: 0 };
  const recent: CategorySessionDto[] = [];
  for (const d of days) {
    const mine = d.blocks.filter((b) => String(b.categoryId) === id).sort((a, b) => b.position - a.position);
    for (const b of mine) {
      const minutes = spentMin({
        plannedMin: b.plannedMin ?? null,
        actualMin: b.actualMin ?? null,
        status: b.status,
      });
      time.total += minutes;
      if (d.date >= monthAgo) time.month += minutes;
      if (d.date >= monday) time.week += minutes;
      if (recent.length < RECENT)
        recent.push({ date: d.date, blockId: String(b._id), title: b.title, status: b.status, minutes });
    }
  }
  return {
    ...toCategoryDto(c),
    notes: c.notes ?? '',
    items: (c.items ?? []).map((i) => ({ id: String(i._id), title: i.title, done: i.done })),
    time,
    recent,
  };
}
