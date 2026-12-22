import { describe, expect, it } from 'vitest';
import { twoUsers } from './helpers.js';

const D = '2026-12-14';

describe('nutrition', () => {
  it('foods: add, edit, unique names, delete, private', async () => {
    const { me, other } = await twoUsers();
    const f = await me.post('/foods', { name: 'Eggs (2)', protein: 12, kcal: 140 });
    expect(f.status).toBe(201);
    expect((await me.post('/foods', { name: 'eggs (2)' })).status).toBe(409);
    expect((await me.patch(`/foods/${f.body.id}`, { protein: 13 })).body.protein).toBe(13);
    expect((await other.get('/foods')).body.items).toEqual([]);
    expect((await other.del(`/foods/${f.body.id}`)).status).toBe(404);
    expect((await me.del(`/foods/${f.body.id}`)).status).toBe(204);
  });

  it('diet day: saves entries and water, sums protein and calories, range totals', async () => {
    const { me, other } = await twoUsers();
    expect((await me.get(`/diet/${D}`)).body).toMatchObject({
      date: D,
      entries: [],
      water: null,
      protein: 0,
    });
    const put = await me.put(`/diet/${D}`, {
      water: 2.5,
      entries: [
        { meal: 'Breakfast', name: 'Oats', protein: 10.5, kcal: 300 },
        { meal: 'Lunch', name: 'Dal rice', protein: 15, kcal: 550 },
        { meal: 'Snack', name: 'Tea' },
      ],
    });
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject({ water: 2.5, protein: 25.5, kcal: 850 });
    expect(put.body.entries).toHaveLength(3);
    // ids stay stable when the same entries are sent back
    const again = await me.put(`/diet/${D}`, { water: 3, entries: put.body.entries });
    expect(again.body.entries.map((e: { id: string }) => e.id)).toEqual(
      put.body.entries.map((e: { id: string }) => e.id),
    );
    expect((await me.put(`/diet/${D}`, { entries: [{ meal: 'Brunch' }] })).status).toBe(400);
    const range = await me.get(`/diet?from=2026-12-08&to=${D}`);
    expect(range.body.items).toEqual([{ date: D, protein: 25.5, kcal: 850, water: 3 }]);
    expect((await other.get(`/diet/${D}`)).body.entries).toEqual([]);
    expect((await me.get(`/diet?from=${D}&to=2026-12-01`)).status).toBe(400);
  });
});

describe('workouts and body', () => {
  it('routines with items; workout days; weekly totals', async () => {
    const { me } = await twoUsers();
    const r = await me.post('/routines', {
      name: 'Push',
      items: [
        { name: 'Push-ups', detail: '3 × 15' },
        { name: 'Dips', detail: '3 × 10' },
      ],
    });
    expect(r.status).toBe(201);
    expect(r.body.items).toHaveLength(2);
    const p = await me.patch(`/routines/${r.body.id}`, {
      items: [...r.body.items, { name: 'Plank', detail: '1 min' }],
    });
    expect(p.body.items.map((i: { name: string }) => i.name)).toEqual(['Push-ups', 'Dips', 'Plank']);
    expect(p.body.items[0].id).toBe(r.body.items[0].id);

    const w = await me.put(`/workouts/${D}`, {
      entries: [
        { name: 'Push-ups', detail: '3 × 15', minutes: 10, done: true },
        { name: 'Run', detail: '3 km', minutes: 20, done: false },
      ],
    });
    expect(w.body.entries).toHaveLength(2);
    const range = await me.get(`/workouts?from=2026-12-14&to=2026-12-20`);
    expect(range.body.items).toEqual([{ date: D, done: 1, total: 2, minutes: 10 }]);
  });

  it('body measurements: one per date, upsert, delete', async () => {
    const { me, other } = await twoUsers();
    await me.put(`/body/${D}`, { waist: 84.5, weight: 72 });
    await me.put(`/body/${D}`, { waist: 84, weight: 72 }); // PUT replaces the whole row
    await me.put('/body/2026-12-07', { waist: 85 });
    const r = await me.get('/body?from=2026-01-01&to=2026-12-31');
    expect(r.body.items).toEqual([
      { date: '2026-12-07', waist: 85, weight: null },
      { date: D, waist: 84, weight: 72 },
    ]);
    expect((await other.get('/body?from=2026-01-01&to=2026-12-31')).body.items).toEqual([]);
    expect((await me.del(`/body/${D}`)).status).toBe(204);
    expect((await me.del(`/body/${D}`)).status).toBe(404);
  });
});

describe('daily numbers', () => {
  it('define numbers, log values per date, clear with null, only own ids', async () => {
    const { me, other } = await twoUsers();
    const a = await me.post('/metrics', { name: 'DSA problems', target: 4 });
    const b = await me.post('/metrics', { name: 'Screen time', unit: 'h', target: 2, better: 'lower' });
    expect(b.body).toMatchObject({ position: 1, better: 'lower', unit: 'h' });
    const log = await me.put(`/metric-logs/${D}`, { values: { [a.body.id]: 5, [b.body.id]: 3.5 } });
    expect(log.body).toEqual({ date: D, values: { [a.body.id]: 5, [b.body.id]: 3.5 } });
    const cleared = await me.put(`/metric-logs/${D}`, { values: { [b.body.id]: null } });
    expect(cleared.body.values).toEqual({ [a.body.id]: 5 });
    expect((await other.put(`/metric-logs/${D}`, { values: { [a.body.id]: 1 } })).status).toBe(400);
    const range = await me.get(`/metric-logs?from=2026-12-08&to=${D}`);
    expect(range.body.items).toEqual([{ date: D, values: { [a.body.id]: 5 } }]);
    // deleting a number removes its logged values too
    await me.del(`/metrics/${a.body.id}`);
    expect((await me.get(`/metric-logs?from=${D}&to=${D}`)).body.items[0].values).toEqual({});
  });
});
