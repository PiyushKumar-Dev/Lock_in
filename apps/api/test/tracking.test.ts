import { describe, expect, it } from 'vitest';
import { addDays, mondayOf, nowIn } from '@lockin/shared';
import { twoUsers } from './helpers.js';
import { DailyScore } from '../src/models/DailyScore.js';

const TZ = 'Asia/Kolkata'; // helpers sign users up in this zone
const today = () => nowIn(TZ).date;

describe('tasks', () => {
  it('a task scores on its due date: done = full credit', async () => {
    const { me } = await twoUsers();
    const D = today();
    await me.put(`/days/${D}`, { blocks: [{ title: 'Block', plannedMin: 60, status: 'done' }] });
    const t = await me.post('/tasks', { title: 'Send CV', due: D, priority: 1 });
    expect(t.status).toBe(201);
    expect(t.body).toMatchObject({ scope: 'day', priority: 1, done: false });
    // 1 done block + 1 open task = 50%
    expect((await DailyScore.findOne({ date: D }))!.score).toBe(50);
    const done = await me.post(`/tasks/${t.body.id}/done`);
    expect(done.body).toMatchObject({ done: true, doneAt: D });
    expect((await DailyScore.findOne({ date: D }))!.score).toBe(100);
    expect((await me.get(`/days/${D}`)).body.score.score).toBe(100);
  });

  it('a missed task costs 0.5 on the day it was marked missed, not its due date', async () => {
    const { me } = await twoUsers();
    const D = today();
    const due = addDays(D, -3);
    const t = await me.post('/tasks', { title: 'Old', due });
    expect((await DailyScore.findOne({ date: due }))!.total).toBe(1);
    const missed = await me.post(`/tasks/${t.body.id}/missed`);
    expect(missed.body).toMatchObject({ missed: true, missedOn: D, done: false });
    // moved off its due date…
    expect(await DailyScore.findOne({ date: due })).toBeNull();
    // …onto today, with the penalty: (0 − 0.5) / 1 → 0
    expect(await DailyScore.findOne({ date: D })).toMatchObject({ total: 1, missed: 1, score: 0 });
    const reopened = await me.post(`/tasks/${t.body.id}/reopen`);
    expect(reopened.body).toMatchObject({ missed: false, missedOn: null });
    expect(await DailyScore.findOne({ date: D })).toBeNull();
    expect((await DailyScore.findOne({ date: due }))!.total).toBe(1);
  });

  it('marking done clears missed; edit and delete rescore', async () => {
    const { me } = await twoUsers();
    const D = today();
    const t = await me.post('/tasks', { title: 'X', due: D });
    await me.post(`/tasks/${t.body.id}/missed`);
    const d = await me.patch(`/tasks/${t.body.id}`, { done: true, title: 'X2', budget: 499 });
    expect(d.body).toMatchObject({ done: true, missed: false, missedOn: null, title: 'X2', budget: 499 });
    const moved = await me.patch(`/tasks/${t.body.id}`, { due: addDays(D, 1) });
    expect(moved.body.due).toBe(addDays(D, 1));
    expect(await DailyScore.findOne({ date: D })).toBeNull();
    expect((await me.del(`/tasks/${t.body.id}`)).status).toBe(204);
    expect(await DailyScore.countDocuments()).toBe(0);
    expect((await me.get(`/tasks/${t.body.id}`)).status).toBe(404);
  });

  it('lists with filters, sort and cursor pagination', async () => {
    const { me } = await twoUsers();
    const D = today();
    await me.post('/tasks', { title: 'p3 soon', priority: 3, due: D });
    await me.post('/tasks', { title: 'p1 later', priority: 1, due: addDays(D, 5) });
    await me.post('/tasks', { title: 'p2 none', priority: 2, scope: 'personal', budget: 1200 });
    const done = await me.post('/tasks', { title: 'finished', priority: 1, due: D });
    await me.post(`/tasks/${done.body.id}/done`);

    const byPri = await me.get('/tasks');
    expect(byPri.body.items.map((t: { title: string }) => t.title)).toEqual([
      'p1 later',
      'p2 none',
      'p3 soon',
    ]);
    const byDue = await me.get('/tasks?sort=due');
    expect(byDue.body.items.map((t: { title: string }) => t.title)).toEqual([
      'p3 soon',
      'p1 later',
      'p2 none',
    ]);
    expect((await me.get('/tasks?status=done')).body.items).toHaveLength(1);
    expect((await me.get('/tasks?scope=personal')).body.items[0].budget).toBe(1200);

    const p1 = await me.get('/tasks?status=all&limit=2');
    expect(p1.body.items).toHaveLength(2);
    const p2 = await me.get(`/tasks?status=all&limit=2&cursor=${p1.body.nextCursor}`);
    expect(p2.body.items).toHaveLength(2);
    expect(p2.body.nextCursor).toBeNull();
  });

  it('today panel shows due, overdue and undated day tasks', async () => {
    const { me } = await twoUsers();
    const D = today();
    await me.post('/tasks', { title: 'due today', due: D });
    await me.post('/tasks', { title: 'overdue', due: addDays(D, -2) });
    await me.post('/tasks', { title: 'undated day task' });
    await me.post('/tasks', { title: 'undated personal', scope: 'personal' });
    await me.post('/tasks', { title: 'future', due: addDays(D, 2) });
    const list = await me.get(`/tasks?for=${D}`);
    expect(list.body.items.map((t: { title: string }) => t.title).sort()).toEqual([
      'due today',
      'overdue',
      'undated day task',
    ]);
    // a past day only shows what scores on it
    expect(
      (await me.get(`/tasks?for=${addDays(D, -2)}`)).body.items.map((t: { title: string }) => t.title),
    ).toEqual(['overdue']);
  });
});

describe('week plans', () => {
  it('saves goals and per-day items; only Mondays', async () => {
    const { me } = await twoUsers();
    const mon = mondayOf(today());
    expect((await me.get(`/weeks/${mon}`)).body).toEqual({
      monday: mon,
      goals: [],
      days: [[], [], [], [], [], [], []],
    });
    const put = await me.put(`/weeks/${mon}`, {
      goals: [{ title: 'Ship v1', done: false }],
      days: [[{ title: 'Gym' }], [], [], [], [], [], [{ title: 'Review', done: true }]],
    });
    expect(put.body.goals[0]).toMatchObject({ title: 'Ship v1', done: false, id: expect.any(String) });
    expect(put.body.days[6][0]).toMatchObject({ title: 'Review', done: true });
    const id = put.body.goals[0].id;
    const again = await me.put(`/weeks/${mon}`, {
      goals: [{ id, title: 'Ship v1', done: true }],
      days: put.body.days,
    });
    expect(again.body.goals[0]).toMatchObject({ id, done: true });
    expect((await me.get(`/weeks/${addDays(mon, 1)}`)).status).toBe(400);
  });
});

describe('month goals', () => {
  it('CRUD and carry unfinished goals to next month', async () => {
    const { me } = await twoUsers();
    const a = await me.post('/month-goals', {
      month: '2026-12',
      title: 'Finish course',
      progress: 40,
      status: 'in_progress',
    });
    await me.post('/month-goals', { month: '2026-12', title: 'Done one', status: 'done' });
    expect(a.status).toBe(201);
    expect((await me.patch(`/month-goals/${a.body.id}`, { progress: 70 })).body.progress).toBe(70);
    expect((await me.patch(`/month-goals/${a.body.id}`, { progress: 170 })).status).toBe(400);
    expect((await me.get('/month-goals?month=2026-12')).body.items).toHaveLength(2);
    const carried = await me.post('/month-goals/carry', { from: '2026-12', to: '2027-01' });
    expect(carried.body.items.map((g: { title: string }) => g.title)).toEqual(['Finish course']);
    // carrying twice doesn't duplicate
    expect((await me.post('/month-goals/carry', { from: '2026-12', to: '2027-01' })).body.items).toEqual([]);
    expect((await me.del(`/month-goals/${a.body.id}`)).status).toBe(204);
  });
});

describe('stats', () => {
  it('range, heatmap and summary are computed from stored scores', async () => {
    const { me } = await twoUsers();
    const D = today();
    const mon = mondayOf(D);
    await me.put(`/days/${D}`, {
      blocks: [
        { title: 'a', plannedMin: 60, status: 'done' },
        { title: 'b', plannedMin: 60 },
      ],
    });
    await me.put(`/days/${addDays(D, -1)}`, { blocks: [{ title: 'a', plannedMin: 300, status: 'done' }] });
    await me.post('/tasks', { title: 't', due: addDays(D, 1) });

    const r = await me.get(`/stats/range?from=${addDays(D, -1)}&to=${addDays(D, 1)}`);
    expect(r.body.days.map((d: { score: number | null }) => d.score)).toEqual([100, 50, 0]);
    expect(r.body.days[2].tasksDue).toBe(1);
    expect(r.body.days[0].qualifies).toBe(true);
    expect(r.body.period).toMatchObject({ done: 2, total: 4, score: 50 });
    expect((await me.get(`/stats/range?from=${D}&to=${addDays(D, -1)}`)).status).toBe(400);
    expect((await me.get(`/stats/range?from=2020-01-01&to=2026-01-01`)).status).toBe(400);

    const h = await me.get(`/stats/heatmap?year=${D.slice(0, 4)}`);
    expect(h.body.days.find((d: { date: string }) => d.date === D).score).toBe(50);

    const s = await me.get('/stats/summary');
    expect(s.body).toMatchObject({ today: D, streakAt: 60, day: { today: 50, done: 1, total: 2 } });
    const inWeek = [addDays(D, -1), D, addDays(D, 1)].filter((d) => d >= mon && d <= addDays(mon, 6));
    expect(s.body.week.total).toBeGreaterThanOrEqual(inWeek.length ? 2 : 0);
    expect(s.body.streak.current).toBeGreaterThanOrEqual(1);
  });
});

describe('isolation', () => {
  it("tasks, weeks and month goals can't be read or changed by someone else", async () => {
    const { me, other, anon } = await twoUsers();
    const t = await me.post('/tasks', { title: 'mine', due: today() });
    const mon = mondayOf(today());
    await me.put(`/weeks/${mon}`, { goals: [{ title: 'secret' }], days: [[], [], [], [], [], [], []] });
    const g = await me.post('/month-goals', { month: '2026-12', title: 'secret goal' });

    for (const res of [
      await other.get(`/tasks/${t.body.id}`),
      await other.patch(`/tasks/${t.body.id}`, { title: 'x' }),
      await other.post(`/tasks/${t.body.id}/done`),
      await other.post(`/tasks/${t.body.id}/missed`),
      await other.del(`/tasks/${t.body.id}`),
      await other.patch(`/month-goals/${g.body.id}`, { title: 'x' }),
      await other.del(`/month-goals/${g.body.id}`),
    ]) {
      expect(res.status).toBe(404);
    }
    expect((await other.get('/tasks?status=all')).body.items).toEqual([]);
    expect((await other.get(`/weeks/${mon}`)).body.goals).toEqual([]);
    expect((await other.get('/month-goals?month=2026-12')).body.items).toEqual([]);
    expect((await other.get(`/stats/range?from=${today()}&to=${today()}`)).body.days[0].tasksDue).toBe(0);
    expect((await me.get(`/tasks/${t.body.id}`)).body.title).toBe('mine');
    for (const p of [
      '/api/v1/tasks',
      `/api/v1/weeks/${mon}`,
      '/api/v1/month-goals?month=2026-12',
      '/api/v1/stats/summary',
    ]) {
      expect((await anon.get(p)).status).toBe(401);
    }
  });
});
