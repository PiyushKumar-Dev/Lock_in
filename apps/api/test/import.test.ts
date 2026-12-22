import { describe, expect, it } from 'vitest';
import { twoUsers } from './helpers.js';
import { DailyScore } from '../src/models/DailyScore.js';

/** A made-up backup in the old tracker's format (shape only; nobody's real data). */
const backup = () => ({
  v: 1,
  settings: { dayStart: '06:30', protein: 100, kcal: 2200, water: 3, streakAt: 60 },
  job: { title: 'Finish the thesis', target: '2027-03-31', company: '', done: false, doneAt: null },
  categories: [
    { id: 'c1', name: 'Study', color: '#1d4ed8' },
    { id: 'c2', name: 'Health', color: 'not-a-colour' },
  ],
  metrics: [{ id: 'm1', name: 'Pages read', unit: '', target: 20, better: 'higher' }],
  templates: [
    {
      id: 't1',
      name: 'Weekday',
      blocks: [{ id: 'b', title: 'Read', cat: 'c1', planned: 60, fixed: '07:00' }],
    },
  ],
  days: {
    '2026-11-02': {
      notes: 'good day',
      blocks: [
        {
          title: 'Read',
          cat: 'c1',
          planned: 60,
          actual: null,
          fixed: '07:00',
          started: '',
          status: 'done',
          notes: '',
        },
        {
          title: 'Walk',
          cat: 'c2',
          planned: 30,
          actual: 15,
          fixed: '',
          started: '',
          status: 'partial',
          notes: '',
        },
        { title: 'Old style', cat: 'zzz', planned: 30, done: true },
      ],
    },
    'not-a-date': { blocks: [{ title: 'x' }] },
  },
  tasks: [
    {
      id: 'k1',
      title: 'Submit form',
      scope: 'day',
      pri: 1,
      due: '2026-11-02',
      done: true,
      doneAt: '2026-11-02',
      notes: '',
    },
    {
      id: 'k2',
      title: 'Call bank',
      scope: 'week',
      pri: 9,
      due: '',
      done: false,
      missed: true,
      missedOn: '2026-11-03',
    },
    { title: '' },
  ],
  extra: [{ id: 'x1', item: 'New headphones', due: '2026-12-20', budget: 2500, done: false, notes: '' }],
  weeks: {
    '2026-11-02': {
      goals: [{ id: 'g', text: 'Finish chapter 2', done: true }],
      days: [[{ text: 'Laundry', done: false }], [], [], [], [], [], []],
    },
    '2026-11-04': { goals: [{ text: 'not a monday' }], days: [] },
  },
  goals: [
    {
      id: 'mg',
      month: '2026-11',
      title: 'Read 2 books',
      cat: 'c1',
      target: '2',
      deadline: '',
      status: 'In progress',
      progress: 50,
    },
  ],
  diet: {
    '2026-11-02': { water: 2.5, entries: [{ id: 'e', meal: 'Lunch', food: 'Rice', protein: 6, kcal: 300 }] },
  },
  foods: [{ id: 'f', name: 'Rice', protein: 6, kcal: 300 }],
  exercise: {
    '2026-11-02': { entries: [{ id: 'w', name: 'Squats', detail: '3 × 12', minutes: 10, done: true }] },
  },
  routines: [{ id: 'r', name: 'Legs', items: [{ id: 'i', name: 'Squats', detail: '3 × 12' }] }],
  body: [
    { id: 'b1', date: '2026-11-01', waist: 86, weight: null },
    { id: 'b2', date: '2026-11-01', waist: 85.5, weight: 70 },
  ],
  mlog: { '2026-11-02': { m1: 25, unknown: 3 } },
  grocery: [{ id: 'g1', item: 'Milk' }],
});

const counts = {
  categories: 2,
  templates: 1,
  days: 1,
  tasks: 3,
  weeks: 1,
  monthGoals: 1,
  foods: 1,
  dietDays: 1,
  routines: 1,
  workoutDays: 1,
  bodyMeasurements: 1,
  metrics: 1,
  metricLogs: 1,
};

describe('old tracker import', () => {
  it('dry run previews without writing', async () => {
    const { me } = await twoUsers();
    const r = await me.post('/import/legacy', { data: backup(), dryRun: true });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ dryRun: true, mode: 'merge', counts, mainGoal: true, settings: false });
    expect(r.body.skipped[0]).toMatch(/1 grocery item/);
    expect((await me.get('/tasks?status=all')).body.items).toEqual([]);
  });

  it('imports everything, maps fields, and scores the imported days', async () => {
    const { me, other } = await twoUsers();
    const r = await me.post('/import/legacy', { data: backup() });
    expect(r.body.counts).toEqual(counts);

    const day = (await me.get('/days/2026-11-02')).body;
    expect(day.notes).toBe('good day');
    expect(day.blocks.map((b: { status: string }) => b.status)).toEqual(['done', 'partial', 'done']);
    const cats = (await me.get('/categories')).body.items;
    expect(cats.map((c: { name: string; color: string }) => [c.name, c.color])).toEqual([
      ['Study', '#1d4ed8'],
      ['Health', '#64748b'],
    ]);
    expect(day.blocks[0].categoryId).toBe(cats[0].id);
    expect(day.blocks[2].categoryId).toBeNull();
    // 3 blocks (1 + 0.5 + 1) + 1 done task due that day → 3.5 / 4
    expect((await DailyScore.findOne({ date: '2026-11-02' }))!.score).toBe(88);

    const tasks = (await me.get('/tasks?status=all&sort=due')).body.items;
    expect(tasks).toHaveLength(3);
    expect(tasks.find((t: { title: string }) => t.title === 'Call bank')).toMatchObject({
      scope: 'week',
      priority: 2,
      missed: true,
      missedOn: '2026-11-03',
    });
    expect(tasks.find((t: { title: string }) => t.title === 'New headphones')).toMatchObject({
      scope: 'personal',
      budget: 2500,
    });
    const week = (await me.get('/weeks/2026-11-02')).body;
    expect(week.goals[0]).toMatchObject({ title: 'Finish chapter 2', done: true });
    expect(week.days[0][0].title).toBe('Laundry');
    const goals = (await me.get('/month-goals?month=2026-11')).body.items;
    expect(goals[0]).toMatchObject({
      status: 'in_progress',
      progress: 50,
      categoryId: cats[0].id,
      deadline: null,
    });
    expect((await me.get('/diet/2026-11-02')).body).toMatchObject({ water: 2.5, protein: 6 });
    expect((await me.get('/body?from=2026-11-01&to=2026-11-30')).body.items).toEqual([
      { date: '2026-11-01', waist: 85.5, weight: 70 },
    ]);
    const metrics = (await me.get('/metrics')).body.items;
    expect((await me.get('/metric-logs?from=2026-11-02&to=2026-11-02')).body.items[0].values).toEqual({
      [metrics[0].id]: 25,
    });
    const meNow = (await me.get('/me')).body;
    expect(meNow.mainGoal).toMatchObject({ title: 'Finish the thesis', targetDate: '2027-03-31' });
    expect(meNow.settings.dayStart).toBe('06:00'); // merge keeps your own settings
    expect((await other.get('/tasks?status=all')).body.items).toEqual([]);
  });

  it('merge twice adds nothing new; replace wipes and re-imports with settings', async () => {
    const { me } = await twoUsers();
    await me.post('/import/legacy', { data: backup() });
    const again = await me.post('/import/legacy', { data: backup(), dryRun: true });
    expect(Object.values(again.body.counts).every((n) => n === 0)).toBe(true);

    await me.post('/tasks', { title: 'Added in Lock-in' });
    const rep = await me.post('/import/legacy', { data: backup(), mode: 'replace' });
    expect(rep.body).toMatchObject({ counts, settings: true });
    const titles = (await me.get('/tasks?status=all')).body.items.map((t: { title: string }) => t.title);
    expect(titles).not.toContain('Added in Lock-in');
    expect((await me.get('/me')).body.settings).toMatchObject({
      dayStart: '06:30',
      proteinTarget: 100,
      waterTarget: 3,
    });
  });

  it('rejects things that are not a backup', async () => {
    const { me } = await twoUsers();
    expect((await me.post('/import/legacy', { data: { hello: 1 } })).status).toBe(400);
    expect((await me.post('/import/legacy', { data: [1, 2] })).status).toBe(400);
    const evil = {
      ...backup(),
      tasks: [{ title: { $gt: '' } }],
      days: { '2026-11-05': { blocks: [{ title: 'x'.repeat(500), planned: 1e9 }] } },
    };
    const r = await me.post('/import/legacy', { data: evil });
    expect(r.status).toBe(200);
    const d = (await me.get('/days/2026-11-05')).body.blocks[0];
    expect(d.title).toHaveLength(120);
    expect(d.plannedMin).toBe(1440);
  });
});
