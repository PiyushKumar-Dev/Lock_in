import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { addDays, nowIn } from '@lockin/shared';
import { app, people } from './helpers.js';
import { User } from '../src/models/User.js';
import { DailyScore } from '../src/models/DailyScore.js';
import { ActivityEvent, Notification } from '../src/models/Activity.js';
import { clearLeaderboardCache, computeBoard } from '../src/modules/leaderboards/service.js';
import { runTick } from '../src/jobs/tick.js';

type P = Awaited<ReturnType<typeof people>>[number];
const TZ = 'Asia/Kolkata';
const today = () => nowIn(TZ).date;
const verifyAll = () => User.updateMany({}, { $set: { emailVerified: true } });
/** Pretend everyone signed up a while ago so "all time" has room. */
const backdate = (days = 40) =>
  User.collection.updateMany({}, { $set: { createdAt: new Date(Date.now() - days * 86_400_000) } });
const seed = (u: P, date: string, score: number, qualifies = true) =>
  DailyScore.create({
    userId: u.id,
    date,
    score,
    credit: score / 20,
    missed: 0,
    done: 5,
    total: 5,
    plannedMin: 300,
    qualifies,
  });
const seedRun = async (u: P, scores: number[], qualifies = true) => {
  for (const [i, s] of scores.entries()) await seed(u, addDays(today(), -i), s, qualifies);
};
async function befriend(a: P, b: P) {
  const r = await a.post('/friends/requests', { username: b.username });
  await b.post(`/friends/requests/${r.body.id}/accept`);
}
/** A whole day of 5 finished blocks (100%, qualifies). */
const perfectDay = (u: P, date: string) =>
  u.put(`/days/${date}`, {
    blocks: Array.from({ length: 5 }, (_, i) => ({
      title: `B${i}`,
      plannedMin: 60,
      status: 'done',
      actualMin: 60,
    })),
  });

describe('leaderboards', () => {
  it('friends board: ranked by Consistency Score; small days and < 3 days are "not ranked yet"', async () => {
    const [a, b, c, d] = await people(4);
    await verifyAll();
    await backdate();
    for (const x of [b!, c!, d!]) await befriend(a!, x);
    await seedRun(a!, [80, 80, 80]);
    await seedRun(b!, [90, 90, 90]);
    await seedRun(c!, [100, 100, 100], false); // tiny days: don't count
    await seedRun(d!, [100, 100]); // only 2 days

    const res = await a!.get('/leaderboards?scope=friends&period=all');
    expect(res.status).toBe(200);
    const rows = res.body.rows as Array<{
      rank: number | null;
      user: { username: string };
      cs: number | null;
      me: boolean;
    }>;
    expect(rows.map((r) => [r.user.username, r.rank])).toEqual([
      ['user_2', 1],
      ['user_1', 2],
      ['user_4', null],
      ['user_3', null],
    ]);
    expect(rows[1]!.me).toBe(true);
    expect(res.body.me.rank).toBe(2);
    expect(rows[2]!.cs).toBeGreaterThan(0);
    expect(rows[3]!.cs).toBeNull();
    expect(res.body.total).toBe(4);
  });

  it('ties go to the longer streak', async () => {
    const [a, b] = await people(2);
    await verifyAll();
    await backdate();
    await befriend(a!, b!);
    await seedRun(a!, [70, 70, 70]);
    await seedRun(b!, [70, 70, 70]);
    await User.updateOne({ _id: b!.id }, { $set: { 'stats.currentStreak': 9 } });
    const rows = (await a!.get('/leaderboards?period=all')).body.rows;
    expect(rows[0].user.username).toBe('user_2');
  });

  it('unconfirmed emails never appear; you are told why', async () => {
    const [a, b] = await people(2);
    await befriend(a!, b!);
    await User.updateOne({ _id: b!.id }, { $set: { emailVerified: true } });
    const res = await a!.get('/leaderboards?scope=friends');
    expect(res.body.rows.map((r: { user: { username: string } }) => r.user.username)).toEqual(['user_2']);
    expect(res.body).toMatchObject({ me: null, notListed: 'unverified' });
  });

  it('global board: public, confirmed profiles only; blocked people hidden', async () => {
    const [a, b, c, d] = await people(4);
    await verifyAll();
    await b!.patch('/me/privacy', { profile: 'public' });
    await c!.patch('/me/privacy', { profile: 'public' });
    await d!.patch('/me/privacy', { profile: 'private' });
    const names = async (u: P) =>
      (await u.get('/leaderboards?scope=global')).body.rows.map(
        (r: { user: { username: string } }) => r.user.username,
      );
    expect(await names(a!)).toEqual(['user_2', 'user_3']);
    expect((await a!.get('/leaderboards?scope=global')).body.notListed).toBe('not_public');
    await a!.post(`/friends/${c!.id}/block`);
    expect(await names(a!)).toEqual(['user_2']);
    expect(await names(c!)).toEqual(['user_2', 'user_3']); // a isn't public anyway; c still sees b
  });

  it('country board: public profiles that chose the same country as you', async () => {
    const [a, b, c, d, e] = await people(5);
    await verifyAll();
    for (const u of [a!, b!, c!, d!]) await u.patch('/me/privacy', { profile: 'public' });
    const board = async (u: P) => (await u.get('/leaderboards?scope=country')).body;
    const names = async (u: P) =>
      (await board(u)).rows.map((r: { user: { username: string } }) => r.user.username);

    expect(await board(a!)).toMatchObject({ rows: [], country: null, notListed: 'no_country' });
    expect((await a!.patch('/me', { country: 'XX' })).status).toBe(400);
    expect((await a!.patch('/me', { country: 'in' })).body.country).toBe('IN');
    await b!.patch('/me', { country: 'IN' });
    await c!.patch('/me', { country: 'NP' });
    await e!.patch('/me', { country: 'IN' }); // same country, but shares with friends only
    expect(await names(a!)).toEqual(['user_1', 'user_2']);
    expect(await names(c!)).toEqual(['user_3']);
    expect(await names(e!)).toEqual(['user_1', 'user_2']); // may look, isn't listed
    expect(await board(e!)).toMatchObject({ country: 'IN', me: null, notListed: 'not_public' });

    // Leaving takes effect at once, without waiting for the one-minute cache.
    await b!.patch('/me/privacy', { profile: 'friends' });
    expect(await names(a!)).toEqual(['user_1']);
    await a!.patch('/me', { country: null });
    expect((await board(a!)).notListed).toBe('no_country');
  });

  it('a private profile shares no progress, even with friends and group members', async () => {
    const [a, b] = await people(2);
    await verifyAll();
    await befriend(a!, b!);
    const g = (await a!.post('/groups', { name: 'Crew' })).body;
    await b!.post(`/groups/join/${g.inviteCode}`);
    await perfectDay(b!, today());
    await ActivityEvent.create({ userId: b!.id, type: 'streak', payload: { days: 3 }, dedupeKey: 'x' });
    await b!.patch('/me/privacy', { profile: 'private', shareDayPlan: true });

    for (const q of ['scope=friends', `scope=group&groupId=${g.id}`]) {
      expect((await a!.get(`/leaderboards?${q}`)).body.total).toBe(1);
      expect((await b!.get(`/leaderboards?${q}`)).body.total).toBe(2); // you still see yourself
    }
    const row = (await a!.get('/friends')).body.items[0];
    expect(row.user.username).toBe('user_2');
    expect(row).not.toHaveProperty('today');
    expect(row).not.toHaveProperty('streak');
    expect((await a!.get('/users/user_2')).body).toMatchObject({ canSeeStats: false, stats: {} });
    expect((await a!.get('/users/user_2/report')).status).toBe(404);
    expect((await a!.get(`/users/user_2/day/${today()}`)).status).toBe(404);
    const types = (await a!.get('/feed')).body.items.map((e: { type: string }) => e.type);
    expect(types).not.toContain('streak');
  });

  it('group board: members only', async () => {
    const [a, b, c] = await people(3);
    await verifyAll();
    const g = (await a!.post('/groups', { name: 'Crew' })).body;
    await b!.post(`/groups/join/${g.inviteCode}`);
    const res = await b!.get(`/leaderboards?scope=group&groupId=${g.id}`);
    expect(res.body.rows).toHaveLength(2);
    expect((await c!.get(`/leaderboards?scope=group&groupId=${g.id}`)).status).toBe(404);
    expect((await c!.get('/leaderboards?scope=group')).status).toBe(400);
    // the cached board is still membership-checked
    expect((await c!.get(`/leaderboards?scope=group&groupId=${g.id}`)).status).toBe(404);
  });

  it('respects privacy: no streak / no sparkline when those are switched off', async () => {
    const [a, b] = await people(2);
    await verifyAll();
    await befriend(a!, b!);
    await b!.patch('/me/privacy', { showStreak: false, showDayScore: false });
    const row = (await a!.get('/leaderboards')).body.rows.find(
      (r: { user: { username: string } }) => r.user.username === 'user_2',
    );
    expect(row.streak).toBeUndefined();
    expect(row.spark).toBeUndefined();
    const mine = (await a!.get('/leaderboards')).body.me;
    expect(mine.spark).toHaveLength(7);
  });

  it("weeks follow each person's calendar; change vs last week", async () => {
    const [a] = await people(1);
    await backdate(30);
    const now = new Date('2026-12-17T06:00:00Z'); // Thursday in India
    for (const d of ['2026-12-14', '2026-12-15', '2026-12-16']) await seed(a!, d, 90);
    for (const d of ['2026-12-08', '2026-12-09', '2026-12-10']) await seed(a!, d, 60);
    const u = await User.find(
      {},
      {
        username: 1,
        displayName: 1,
        avatarUrl: 1,
        timezone: 1,
        emailVerified: 1,
        privacy: 1,
        stats: 1,
        createdAt: 1,
      },
    ).lean();
    const board = await computeBoard(u as never, 'week', now);
    const r = board.rows[0]!;
    // this week: 0.7×90 + 0.3×(3/4×100) = 63 + 22.5 = 85.5 · last week: 0.7×60 + 0.3×(3/7×100) = 42 + 12.9 = 54.9
    expect(r).toMatchObject({ rank: 1, cs: 85.5, activeDays: 3, delta: 30.6 });
    expect(r.spark).toEqual([null, null, null, 90, 90, 90, null]);
  });
});

describe('feed, reactions and notifications', () => {
  it('friend requests and acceptances ring the bell', async () => {
    const [a, b] = await people(2);
    await befriend(a!, b!);
    const bell = (await b!.get('/notifications')).body.items;
    expect(bell).toHaveLength(1);
    expect(bell[0]).toMatchObject({ type: 'friend_request', actor: { username: 'user_1' }, read: false });
    expect((await a!.get('/notifications')).body.items[0]).toMatchObject({
      type: 'friend_accepted',
      actor: { username: 'user_2' },
    });
    expect((await b!.get('/notifications/unread-count')).body.count).toBe(1);
    expect((await b!.post('/notifications/read', { all: true })).status).toBe(204);
    expect((await b!.get('/notifications/unread-count')).body.count).toBe(0);
    expect((await b!.post('/notifications/read', {})).status).toBe(400);
  });

  it('joining a group posts an event and tells the owner; group feeds show only their own joins', async () => {
    const [a, b] = await people(2);
    const g1 = (await a!.post('/groups', { name: 'One' })).body;
    const g2 = (await a!.post('/groups', { name: 'Two' })).body;
    await b!.post(`/groups/join/${g1.inviteCode}`);
    await b!.post(`/groups/join/${g2.inviteCode}`);
    expect((await a!.get('/notifications')).body.items.map((n: { type: string }) => n.type)).toEqual([
      'group_join',
      'group_join',
    ]);
    const f1 = (await a!.get(`/feed?scope=group&groupId=${g1.id}`)).body.items;
    expect(f1).toHaveLength(1);
    expect(f1[0]).toMatchObject({
      type: 'group_join',
      payload: { groupName: 'One' },
      user: { username: 'user_2' },
    });
    expect((await b!.get('/feed')).body.items).toHaveLength(2); // your own feed shows both
  });

  it("a friend's feed never shows joins of groups you are not in (and you can't react to them)", async () => {
    const [a, b, c] = await people(3);
    await befriend(a!, b!);
    const secret = (await c!.post('/groups', { name: 'Secret club' })).body;
    const shared = (await c!.post('/groups', { name: 'Shared' })).body;
    await b!.post(`/groups/join/${secret.inviteCode}`);
    await b!.post(`/groups/join/${shared.inviteCode}`);
    await a!.post(`/groups/join/${shared.inviteCode}`);
    const names = (await a!.get('/feed')).body.items
      .filter((e: { type: string }) => e.type === 'group_join')
      .map((e: { payload: { groupName: string }; user: { username: string } }) => e.payload.groupName);
    expect(names).not.toContain('Secret club');
    expect(names).toContain('Shared');
    const hidden = await ActivityEvent.findOne({ type: 'group_join', groupId: secret.id }).lean();
    expect((await a!.post(`/events/${String(hidden!._id)}/react`, { emoji: '💪' })).status).toBe(404);
    // Group feed of a group you are not in: 404.
    expect((await a!.get(`/feed?scope=group&groupId=${secret.id}`)).status).toBe(404);
  });

  it('main goal achieved → feed event; reactions count once per person and notify once', async () => {
    const [a, b, c] = await people(3);
    await befriend(a!, b!);
    await a!.put('/me/main-goal', { title: 'Get the job', company: 'Acme' });
    await a!.post('/me/main-goal/achieve');
    await a!.post('/me/main-goal/reopen');
    await a!.post('/me/main-goal/achieve'); // same goal: no second event
    const feed = (await b!.get('/feed')).body.items;
    expect(feed).toHaveLength(1);
    expect(feed[0]).toMatchObject({
      type: 'goal_achieved',
      payload: { title: 'Get the job', company: 'Acme' },
      mine: false,
    });
    const id = feed[0].id;

    expect((await c!.post(`/events/${id}/react`, { emoji: '👏' })).status).toBe(404); // not a friend
    expect((await b!.post(`/events/${id}/react`, { emoji: '🎉' })).status).toBe(400);
    expect((await b!.post(`/events/${id}/react`, { emoji: '👏' })).status).toBe(204);
    expect((await b!.post(`/events/${id}/react`, { emoji: '🔥' })).status).toBe(204);
    const after = (await b!.get('/feed')).body.items[0];
    expect(after.reactions).toEqual({ '👏': 0, '🔥': 1, '💪': 0 });
    expect(after.myReaction).toBe('🔥');
    const reactions = (await a!.get('/notifications')).body.items.filter(
      (n: { type: string }) => n.type === 'reaction',
    );
    expect(reactions).toHaveLength(1);
    expect((await b!.del(`/events/${id}/react`)).status).toBe(204);
    expect((await b!.get('/feed')).body.items[0].myReaction).toBeNull();
  });

  it('privacy switches hide events from others, not from you', async () => {
    const [a, b] = await people(2);
    await befriend(a!, b!);
    await a!.put('/me/main-goal', { title: 'Run 10k' });
    await a!.post('/me/main-goal/achieve');
    await a!.patch('/me/privacy', { showMainGoal: false });
    expect((await b!.get('/feed')).body.items).toHaveLength(0);
    expect((await a!.get('/feed')).body.items).toHaveLength(1);
    const ev = await ActivityEvent.findOne().lean();
    expect((await b!.post(`/events/${String(ev!._id)}/react`, { emoji: '💪' })).status).toBe(404);
  });

  it('deleting an account removes its events, reactions and notifications', async () => {
    const [a, b] = await people(2);
    await befriend(a!, b!);
    await a!.put('/me/main-goal', { title: 'Run 10k' });
    await a!.post('/me/main-goal/achieve');
    const ev = (await b!.get('/feed')).body.items[0];
    await b!.post(`/events/${ev.id}/react`, { emoji: '💪' });
    await a!.del('/account', { confirm: 'DELETE user_1', password: 'correct horse battery' });
    expect(await ActivityEvent.countDocuments()).toBe(0);
    expect(await Notification.countDocuments()).toBe(0);
  });
});

describe('hourly job', () => {
  it('finalises yesterday once: 100% day and streak milestone events, no duplicates', async () => {
    const [a, b] = await people(2);
    await backdate(10);
    await befriend(a!, b!);
    for (const i of [1, 2, 3]) await perfectDay(a!, addDays(today(), -i));
    await runTick();
    await runTick();
    const events = await ActivityEvent.find({ userId: a!.id }).lean();
    expect(events.map((e) => [e.type, e.payload]).sort()).toEqual([
      ['perfect_day', { date: addDays(today(), -1) }],
      ['streak', { days: 3 }],
    ]);
    expect((await DailyScore.findOne({ userId: a!.id, date: addDays(today(), -1) }))!.final).toBe(true);
    expect((await User.findById(a!.id))!.stats!.lastFinalised).toBe(addDays(today(), -1));
    expect((await b!.get('/feed')).body.items).toHaveLength(2);
  });

  it('a free day keeps the streak without posting its milestone twice', async () => {
    const [a] = await people(1);
    await backdate(10);
    for (const i of [2, 3, 4]) await perfectDay(a!, addDays(today(), -i)); // 3 in a row, then nothing yesterday
    const yesterdayNoon = new Date(Date.now() - 86_400_000);
    await runTick(yesterdayNoon);
    await runTick();
    expect((await User.findById(a!.id))!.stats!.currentStreak).toBe(3);
    expect(await ActivityEvent.countDocuments({ userId: a!.id, type: 'streak' })).toBe(1);
  });

  it('8 PM: warns about a streak at risk (once)', async () => {
    const [a] = await people(1);
    await backdate(10);
    for (const i of [1, 2]) await perfectDay(a!, addDays(today(), -i));
    const at8pm = new Date(`${today()}T14:45:00Z`); // 20:15 in India
    await runTick(at8pm);
    await runTick(at8pm);
    const n = await Notification.find({ userId: a!.id, type: 'streak_risk' }).lean();
    expect(n).toHaveLength(1);
    expect(n[0]!.payload).toMatchObject({ streak: 2, streakAt: 60, score: null, freeDayOn: null });
  });

  it('9 PM: tells you when a friend passes you this week', async () => {
    const [a, b] = await people(2);
    await verifyAll();
    await befriend(a!, b!);
    await seed(a!, today(), 50);
    await seed(b!, today(), 90);
    await User.updateOne(
      { _id: a!.id },
      { $set: { 'stats.boardBelow': [b!.id], 'stats.lastFinalised': addDays(today(), -1) } },
    );
    await User.updateOne({ _id: b!.id }, { $set: { 'stats.lastFinalised': addDays(today(), -1) } });
    clearLeaderboardCache();
    await runTick(new Date(`${today()}T15:45:00Z`)); // 21:15 in India
    const n = await Notification.find({ userId: a!.id, type: 'passed_you' }).lean();
    const monday = new Date(`${today()}T00:00:00Z`).getUTCDay() === 1;
    expect(n).toHaveLength(monday ? 0 : 1); // a new week starts fresh on Monday
    expect((await User.findById(b!.id))!.stats!.boardBelow).toEqual([a!.id]);
  });

  it('can be triggered over HTTP with the secret only', async () => {
    const a = app();
    expect((await request(a).post('/api/v1/internal/cron/tick')).status).toBe(401);
    expect((await request(a).post('/api/v1/internal/cron/tick').set('x-cron-secret', 'nope')).status).toBe(
      401,
    );
    const ok = await request(a)
      .post('/api/v1/internal/cron/tick')
      .set('x-cron-secret', 'test-cron-secret-test-cron-secret-0');
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ users: 0, errors: 0 });
  });
});
