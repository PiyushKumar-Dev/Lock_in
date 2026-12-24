import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { addDays, nowIn } from '@lockin/shared';
import { app, signup } from './helpers.js';
import { DailyScore } from '../src/models/DailyScore.js';
import { Category } from '../src/models/Category.js';
import { User } from '../src/models/User.js';

const D = '2026-12-14';

async function two() {
  const a = app();
  const u1 = await signup(a, 1);
  const u2 = await signup(a, 2);
  const as = (t: string) => ({
    get: (p: string) => request(a).get(`/api/v1${p}`).set('Authorization', `Bearer ${t}`),
    post: (p: string, b?: object) =>
      request(a)
        .post(`/api/v1${p}`)
        .set('Authorization', `Bearer ${t}`)
        .send(b ?? {}),
    put: (p: string, b: object) => request(a).put(`/api/v1${p}`).set('Authorization', `Bearer ${t}`).send(b),
    patch: (p: string, b: object) =>
      request(a).patch(`/api/v1${p}`).set('Authorization', `Bearer ${t}`).send(b),
    del: (p: string) => request(a).delete(`/api/v1${p}`).set('Authorization', `Bearer ${t}`),
  });
  return { me: as(u1.accessToken), other: as(u2.accessToken), anon: request(a) };
}

describe('categories', () => {
  it('CRUD, unique names per user, and deleting clears block references', async () => {
    const { me } = await two();
    const c = await me.post('/categories', { name: 'Study', color: '#2563eb' });
    expect(c.status).toBe(201);
    expect((await me.post('/categories', { name: 'study', color: '#000000' })).status).toBe(409);
    expect((await me.post('/categories', { name: 'X', color: 'blue' })).status).toBe(400);

    await me.put(`/days/${D}`, { blocks: [{ title: 'Read', plannedMin: 30, categoryId: c.body.id }] });
    const renamed = await me.patch(`/categories/${c.body.id}`, { name: 'Deep work' });
    expect(renamed.body.name).toBe('Deep work');
    expect((await me.get('/categories')).body.items).toHaveLength(1);

    expect((await me.del(`/categories/${c.body.id}`)).status).toBe(204);
    expect((await me.get(`/days/${D}`)).body.blocks[0].categoryId).toBeNull();
  });
});

describe('days and blocks', () => {
  it('an unplanned day is empty with a null score', async () => {
    const { me } = await two();
    const d = await me.get(`/days/${D}`);
    expect(d.status).toBe(200);
    expect(d.body).toMatchObject({ date: D, notes: '', blocks: [], score: { score: null, total: 0 } });
  });

  it('PUT saves ordered blocks and the server computes the score', async () => {
    const { me } = await two();
    const res = await me.put(`/days/${D}`, {
      notes: 'Focus',
      blocks: [
        { title: 'A', plannedMin: 60, status: 'done' },
        { title: 'B', plannedMin: 60, status: 'missed' },
        { title: 'C', plannedMin: 60, actualMin: 30, status: 'partial' },
        { title: 'D', plannedMin: 60 },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body.blocks.map((b: { title: string; position: number }) => [b.title, b.position])).toEqual([
      ['A', 0],
      ['B', 1],
      ['C', 2],
      ['D', 3],
    ]);
    // (1 + 0 + 0.5 + 0 − 0.5) / 4 = 25%
    expect(res.body.score.score).toBe(25);
    expect(res.body.score.qualifies).toBe(true);
    const stored = await DailyScore.findOne({ date: D });
    expect(stored).toMatchObject({ score: 25, total: 4, plannedMin: 240, qualifies: true });
  });

  it('ignores score numbers sent by the client', async () => {
    const { me } = await two();
    const res = await me.put(`/days/${D}`, { blocks: [{ title: 'A', plannedMin: 60 }], score: 100 });
    expect(res.status).toBe(400); // unknown key rejected outright
  });

  it('add, patch, start, reorder, delete', async () => {
    const { me } = await two();
    const a = await me.post(`/days/${D}/blocks`, { title: 'First', plannedMin: 30 });
    expect(a.status).toBe(201);
    const id1 = a.body.blocks[0].id;
    const id2 = '64b7f0c2a1b2c3d4e5f60718';
    const b = await me.post(`/days/${D}/blocks`, { id: id2, title: 'Top', plannedMin: 15, index: 0 });
    expect(b.body.blocks.map((x: { id: string }) => x.id)).toEqual([id2, id1]);
    expect((await me.post(`/days/${D}/blocks`, { id: id2, title: 'dup' })).status).toBe(409);

    const p = await me.patch(`/days/${D}/blocks/${id1}`, { status: 'done', actualMin: 25, fixedStart: '' });
    expect(p.body.blocks[1]).toMatchObject({ status: 'done', actualMin: 25, fixedStart: null });

    const s = await me.post(`/days/${D}/blocks/${id1}/start`);
    const tz = (await User.findOne({ username: 'user_1' }))!.timezone;
    expect(s.body.blocks[1].startedAt).toMatch(/^\d{2}:\d{2}$/);
    expect(
      Math.abs(
        nowIn(tz).minutes -
          Number(s.body.blocks[1].startedAt.slice(0, 2)) * 60 -
          Number(s.body.blocks[1].startedAt.slice(3)),
      ),
    ).toBeLessThan(2);

    const r = await me.post(`/days/${D}/blocks/reorder`, { ids: [id1, id2] });
    expect(r.body.blocks.map((x: { id: string }) => x.id)).toEqual([id1, id2]);
    expect((await me.post(`/days/${D}/blocks/reorder`, { ids: [id1] })).status).toBe(400);

    const d = await me.del(`/days/${D}/blocks/${id2}`);
    expect(d.body.blocks).toHaveLength(1);
    expect((await me.del(`/days/${D}/blocks/${id2}`)).status).toBe(404);
  });

  it('removing every block removes the stored score', async () => {
    const { me } = await two();
    const a = await me.post(`/days/${D}/blocks`, { title: 'Only', plannedMin: 30 });
    expect(await DailyScore.countDocuments()).toBe(1);
    await me.del(`/days/${D}/blocks/${a.body.blocks[0].id}`);
    expect(await DailyScore.countDocuments()).toBe(0);
  });

  it('notes, copy-from and validation', async () => {
    const { me } = await two();
    await me.put(`/days/${D}`, {
      blocks: [{ title: 'Gym', plannedMin: 60, status: 'done', actualMin: 50, startedAt: '07:05' }],
    });
    expect((await me.patch(`/days/${D}`, { notes: 'good day' })).body.notes).toBe('good day');
    const next = addDays(D, 1);
    const c = await me.post(`/days/${next}/copy-from/${D}`);
    expect(c.body.blocks[0]).toMatchObject({
      title: 'Gym',
      plannedMin: 60,
      status: 'pending',
      actualMin: null,
      startedAt: null,
    });
    expect((await me.post(`/days/${D}/copy-from/${D}`)).status).toBe(400);
    expect((await me.post(`/days/${D}/copy-from/2020-01-01`)).status).toBe(400);
    expect((await me.get('/days/2026-13-01')).status).toBe(400);
    expect((await me.put(`/days/${D}`, { blocks: Array.from({ length: 61 }, () => ({})) })).status).toBe(400);
  });
});

describe('templates', () => {
  it('has no ready-made days: a new account starts with nothing', async () => {
    const { me } = await two();
    expect((await me.get('/templates')).body.items).toEqual([]);
    expect((await me.get('/categories')).body.items).toEqual([]);
    expect((await me.post(`/days/${D}/apply-template`, { starter: 'work-day' })).status).toBe(400);
  });

  it('save a day as a template, edit it, apply it, delete it', async () => {
    const { me } = await two();
    await me.put(`/days/${D}`, {
      blocks: [{ title: 'Read', plannedMin: 45, status: 'done', fixedStart: '08:00' }],
    });
    const t = await me.post(`/templates/from-day/${D}`, { name: 'Reading day' });
    expect(t.status).toBe(201);
    expect(t.body.blocks[0]).toMatchObject({ title: 'Read', plannedMin: 45, fixedStart: '08:00' });
    expect((await me.post(`/templates/from-day/2020-01-01`, { name: 'Empty' })).status).toBe(400);

    const edited = await me.patch(`/templates/${t.body.id}`, {
      blocks: [
        { title: 'Read', plannedMin: 60 },
        { title: 'Write', plannedMin: 30 },
      ],
    });
    expect(edited.body.blocks).toHaveLength(2);
    const applied = await me.post(`/days/${addDays(D, 1)}/apply-template`, { templateId: t.body.id });
    expect(applied.body.blocks.map((b: { title: string }) => b.title)).toEqual(['Read', 'Write']);
    expect((await me.get('/templates')).body.items).toHaveLength(1);
    expect((await me.get(`/templates/${t.body.id}`)).status).toBe(200);
    expect((await me.del(`/templates/${t.body.id}`)).status).toBe(204);
    expect((await me.post('/templates', { name: 'Blank', blocks: [] })).status).toBe(201);
  });
});

describe('stats', () => {
  it('day breakdown and streak', async () => {
    const { me } = await two();
    const today = nowIn('Asia/Kolkata').date;
    for (const d of [addDays(today, -2), addDays(today, -1)]) {
      await me.put(`/days/${d}`, { blocks: [{ title: 'Work', plannedMin: 60, status: 'done' }] });
    }
    await me.put(`/days/${today}`, {
      blocks: [
        {
          title: 'A',
          plannedMin: 60,
          fixedStart: '06:00',
          startedAt: '06:10',
          actualMin: 50,
          status: 'done',
        },
        { title: 'B', plannedMin: 30, fixedStart: '08:00' },
      ],
    });
    const day = await me.get(`/stats/day/${today}`);
    expect(day.body.blocks[0]).toMatchObject({ late: 10, lateLost: 10, saved: 0 });
    expect(day.body.freeGapMin).toBe(60);

    const s = await me.get('/stats/streak');
    // today is 42% (below 60), so the streak counts the previous two days
    expect(s.body).toMatchObject({
      current: 2,
      best: 2,
      streakAt: 60,
      today: { date: today, onLine: false },
    });
    expect((await User.findOne({ username: 'user_1' }))!.stats!.currentStreak).toBe(2);
  });

  it('a day that reaches the line and then drops leaves no lasting best streak', async () => {
    const { me } = await two();
    const today = nowIn('Asia/Kolkata').date;
    await me.put(`/days/${today}`, { blocks: [{ title: 'Read', plannedMin: 60, status: 'done' }] });
    expect((await me.get('/stats/streak')).body).toMatchObject({ current: 1, best: 1 });
    expect((await me.get('/me')).body.stats).toMatchObject({ currentStreak: 1, bestStreak: 1 });

    // More planned work, not done yet: today falls below the line again.
    await me.put(`/days/${today}`, {
      blocks: [
        { title: 'Read', plannedMin: 60, status: 'done' },
        { title: 'Gym', plannedMin: 60 },
        { title: 'Code', plannedMin: 60 },
      ],
    });
    expect((await me.get('/stats/streak')).body).toMatchObject({ current: 0, best: 0 });
    expect((await me.get('/stats/summary')).body.streak).toEqual({ current: 0, best: 0 });
    expect((await me.get('/me')).body.stats).toMatchObject({ currentStreak: 0, bestStreak: 0 });
    expect((await me.get('/users/user_1')).body.stats.streak).toEqual({ current: 0, best: 0 });
  });
});

describe("nobody can touch another user's data", () => {
  it('days, blocks, categories and templates are isolated', async () => {
    const { me, other, anon } = await two();
    const cat = await me.post('/categories', { name: 'Mine', color: '#123456' });
    const day = await me.put(`/days/${D}`, {
      notes: 'secret',
      blocks: [{ title: 'Private', plannedMin: 30, categoryId: cat.body.id }],
    });
    const blockId = day.body.blocks[0].id;
    await me.put(`/days/${addDays(D, 1)}`, { blocks: [{ title: 'x', plannedMin: 10 }] });
    const tpl = await me.post(`/templates/from-day/${D}`, { name: 'Mine' });

    // Another user sees their own empty day, not mine
    const theirs = await other.get(`/days/${D}`);
    expect(theirs.body.blocks).toEqual([]);
    expect(theirs.body.notes).toBe('');

    expect((await other.patch(`/days/${D}/blocks/${blockId}`, { title: 'hacked' })).status).toBe(404);
    expect((await other.post(`/days/${D}/blocks/${blockId}/start`)).status).toBe(404);
    expect((await other.del(`/days/${D}/blocks/${blockId}`)).status).toBe(404);
    expect((await other.patch(`/categories/${cat.body.id}`, { name: 'x' })).status).toBe(404);
    expect((await other.del(`/categories/${cat.body.id}`)).status).toBe(404);
    expect((await other.get(`/templates/${tpl.body.id}`)).status).toBe(404);
    expect((await other.patch(`/templates/${tpl.body.id}`, { name: 'x' })).status).toBe(404);
    expect((await other.del(`/templates/${tpl.body.id}`)).status).toBe(404);
    expect((await other.post(`/days/${D}/apply-template`, { templateId: tpl.body.id })).status).toBe(404);
    expect((await other.get('/categories')).body.items).toEqual([]);
    expect((await other.get('/templates')).body.items).toEqual([]);
    // can't borrow my category id
    expect(
      (await other.put(`/days/${D}`, { blocks: [{ title: 'y', categoryId: cat.body.id }] })).status,
    ).toBe(400);
    expect(
      (await other.post('/templates', { name: 't', blocks: [{ categoryId: cat.body.id }] })).status,
    ).toBe(400);

    // mine is untouched
    const after = await me.get(`/days/${D}`);
    expect(after.body.blocks[0].title).toBe('Private');
    expect((await me.get(`/templates/${tpl.body.id}`)).status).toBe(200);

    // and everything needs a token
    for (const path of [
      `/api/v1/days/${D}`,
      '/api/v1/categories',
      '/api/v1/templates',
      '/api/v1/stats/streak',
    ]) {
      expect((await anon.get(path)).status).toBe(401);
    }
  });
});

describe('category pages', () => {
  const today = () => nowIn('Asia/Kolkata').date;

  it('goes in the menu with an icon, and renaming it keeps both', async () => {
    const { me } = await two();
    const c = (
      await me.post('/categories', { name: 'Painting', color: '#c11574', icon: '🎨', inSidebar: true })
    ).body;
    expect(c).toMatchObject({ icon: '🎨', inSidebar: true });
    const r = await me.patch(`/categories/${c.id}`, { name: 'Oil painting' });
    expect(r.body).toMatchObject({ name: 'Oil painting', icon: '🎨', inSidebar: true });
  });

  it('works for categories saved before icons and pages existed', async () => {
    const { me } = await two();
    const made = (await me.post('/categories', { name: 'Study', color: '#2563eb' })).body;
    await Category.collection.updateOne(
      { name: 'Study' },
      { $unset: { icon: '', inSidebar: '', notes: '', items: '' } },
    );
    expect((await me.get('/categories')).body.items[0]).toEqual({
      id: made.id,
      name: 'Study',
      color: '#2563eb',
      icon: '',
      inSidebar: false,
      position: 0,
    });
    expect((await me.get(`/categories/${made.id}`)).body).toMatchObject({ notes: '', items: [], recent: [] });
  });

  it('adds up the time spent, and leaves future and unfinished blocks out', async () => {
    const { me } = await two();
    const { id } = (await me.post('/categories', { name: 'Painting', color: '#c11574' })).body;
    await me.put(`/days/${today()}`, {
      blocks: [
        { title: 'Sketch', categoryId: id, plannedMin: 60, status: 'done' },
        { title: 'Colour', categoryId: id, plannedMin: 40, status: 'partial' },
        { title: 'Varnish', categoryId: id, plannedMin: 30 },
        { title: 'Lunch', plannedMin: 45, status: 'done' },
      ],
    });
    await me.put(`/days/${addDays(today(), -60)}`, {
      blocks: [{ title: 'Old one', categoryId: id, plannedMin: 90, actualMin: 100, status: 'done' }],
    });
    await me.put(`/days/${addDays(today(), 1)}`, {
      blocks: [{ title: 'Tomorrow', categoryId: id, plannedMin: 60, status: 'done' }],
    });
    const p = (await me.get(`/categories/${id}`)).body;
    expect(p.time).toEqual({ week: 80, month: 80, total: 180 });
    expect(p.recent.map((x: { title: string }) => x.title)).toEqual([
      'Varnish',
      'Colour',
      'Sketch',
      'Old one',
    ]);
  });

  it('saves notes and a list, and nobody else can open or change them', async () => {
    const { me, other } = await two();
    const { id } = (await me.post('/categories', { name: 'Painting', color: '#c11574' })).body;
    const page = { notes: 'Buy blue', items: [{ title: 'Finish the lake' }, { title: ' ' }] };
    const r = await me.put(`/categories/${id}/page`, page);
    expect(r.body.notes).toBe('Buy blue');
    expect(r.body.items).toMatchObject([{ title: 'Finish the lake', done: false }]);
    expect((await other.get(`/categories/${id}`)).status).toBe(404);
    expect((await other.put(`/categories/${id}/page`, page)).status).toBe(404);
    // The list everyone's pickers use never carries the private notes.
    expect((await me.get('/categories')).body.items[0]).not.toHaveProperty('notes');
  });

  it('keeps your own order', async () => {
    const { me } = await two();
    const ids: string[] = [];
    for (const name of ['A', 'B', 'C'])
      ids.push((await me.post('/categories', { name, color: '#2563eb' })).body.id);
    const next = [ids[2]!, ids[0]!, ids[1]!];
    expect((await me.put('/categories/order', { ids: next })).status).toBe(204);
    expect((await me.get('/categories')).body.items.map((c: { id: string }) => c.id)).toEqual(next);
    expect((await me.put('/categories/order', { ids: ids.slice(1) })).status).toBe(400);
  });
});
