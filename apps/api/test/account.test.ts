import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { nowIn } from '@lockin/shared';
import { app, refreshCookie, signup, twoUsers } from './helpers.js';
import { DailyScore } from '../src/models/DailyScore.js';
import { User } from '../src/models/User.js';
import { Task } from '../src/models/Task.js';
import { RefreshToken } from '../src/models/RefreshToken.js';

const today = () => nowIn('Asia/Kolkata').date;

describe('/me profile, settings and privacy', () => {
  it('updates the profile; usernames stay unique', async () => {
    const { me } = await twoUsers();
    const res = await me.patch('/me', {
      displayName: 'Asha',
      bio: 'Learning DSA',
      timezone: 'Europe/London',
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ displayName: 'Asha', bio: 'Learning DSA', timezone: 'Europe/London' });
    expect((await me.patch('/me', { username: 'user_2' })).status).toBe(409);
    expect((await me.patch('/me', { username: 'Bad Name!' })).status).toBe(400);
    expect((await me.patch('/me', { avatarUrl: 'http://insecure.example/x.png' })).status).toBe(400);
    expect((await me.patch('/me', { email: 'x@y.z' })).status).toBe(400); // not editable here
  });

  it('starting late costs points only on a block with a clock time, whatever the day start', async () => {
    const { me } = await twoUsers();
    const D = today();
    // Started 10 minutes late and done in 50 of 60: those 10 minutes ate into it.
    const block = { title: 'Study', plannedMin: 60, actualMin: 50, startedAt: '07:10', status: 'done' };
    await me.put(`/days/${D}`, { blocks: [{ ...block, fixedStart: '07:00' }] });
    expect((await DailyScore.findOne({ date: D }))!.score).toBe(83);
    const res = await me.patch('/me/settings', { dayStart: '09:00' });
    expect(res.body.settings.dayStart).toBe('09:00');
    expect((await DailyScore.findOne({ date: D }))!.score).toBe(83);
    await me.put(`/days/${D}`, { blocks: [block] });
    expect((await DailyScore.findOne({ date: D }))!.score).toBe(100);
  });

  it('a lock can be used once it is earned, and friends see it', async () => {
    const { me, other } = await twoUsers();
    expect((await me.get('/me')).body.settings.lock).toBe('brass');
    expect((await me.patch('/me/settings', { lock: 'sky' })).body.settings.lock).toBe('sky');
    expect((await me.patch('/me/settings', { lock: 'lava' })).status).toBe(400);
    expect((await me.patch('/me/settings', { lock: 'rainbow' })).status).toBe(400);
    await User.updateOne({ username: 'user_1' }, { $set: { 'stats.bestStreak': 7 } });
    expect((await me.patch('/me/settings', { lock: 'lava' })).body.settings.lock).toBe('lava');
    expect((await other.get('/users/user_1')).body.lock).toBe('lava');
  });

  it('partial settings updates keep the other fields', async () => {
    const { me } = await twoUsers();
    await me.patch('/me/settings', { proteinTarget: 110, waterTarget: 3 });
    const res = await me.patch('/me/settings', { streakAt: 70 });
    expect(res.body.settings).toMatchObject({
      proteinTarget: 110,
      waterTarget: 3,
      streakAt: 70,
      dayStart: '06:00',
    });
    expect((await me.patch('/me/settings', { streakAt: 0 })).status).toBe(400);
  });

  it('privacy toggles', async () => {
    const { me } = await twoUsers();
    const res = await me.patch('/me/privacy', { profile: 'private', showStreak: false });
    expect(res.body.privacy).toMatchObject({ profile: 'private', showStreak: false, showDayScore: true });
    expect((await me.patch('/me/privacy', { profile: 'everyone' })).status).toBe(400);
  });
});

describe('main goal and onboarding', () => {
  it('set, achieve, reopen, clear', async () => {
    const { me } = await twoUsers();
    let r = await me.put('/me/main-goal', { title: 'Get a software job', targetDate: '2027-04-30' });
    expect(r.body.mainGoal).toMatchObject({
      title: 'Get a software job',
      targetDate: '2027-04-30',
      done: false,
    });
    r = await me.post('/me/main-goal/achieve');
    expect(r.body.mainGoal.done).toBe(true);
    expect(r.body.mainGoal.doneAt).toBeTruthy();
    // editing details of the same goal keeps it achieved
    r = await me.put('/me/main-goal', {
      title: 'Get a software job',
      targetDate: '2027-05-31',
      company: 'Acme',
    });
    expect(r.body.mainGoal).toMatchObject({ done: true, company: 'Acme', targetDate: '2027-05-31' });
    r = await me.post('/me/main-goal/reopen');
    expect(r.body.mainGoal.done).toBe(false);
    r = await me.del('/me/main-goal');
    expect(r.body.mainGoal).toBeNull();
    expect((await me.post('/me/main-goal/achieve')).status).toBe(400);
  });

  it('onboarding saves who you are and what you track, and plans nothing for you', async () => {
    const { me } = await twoUsers();
    expect((await me.get('/me')).body.onboarded).toBe(false);
    const r = await me.post('/me/onboarding', {
      dayStart: '07:00',
      streakAt: 70,
      profile: 'public',
      mainGoal: { title: 'Crack GATE' },
      about: { role: 'student', focus: ' JEE ' },
      categories: [
        { name: 'Physics', color: '#2563eb', icon: '⚛️', inSidebar: true },
        { name: 'physics', color: '#0f766e' },
      ],
      hiddenPages: ['health'],
    });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      onboarded: true,
      about: { role: 'student', focus: 'JEE' },
      settings: { dayStart: '07:00', streakAt: 70, hiddenPages: ['health'] },
      privacy: { profile: 'public' },
      mainGoal: { title: 'Crack GATE' },
    });
    expect((await me.get('/categories')).body.items).toMatchObject([
      { name: 'Physics', icon: '⚛️', inSidebar: true },
    ]);
    expect((await me.get('/templates')).body.items).toEqual([]);
    expect((await me.get(`/days/${today()}`)).body.blocks).toEqual([]);
  });

  it('accounts made before these questions keep every page and can answer later', async () => {
    const { me } = await twoUsers();
    await User.collection.updateMany({}, { $unset: { about: '', 'settings.hiddenPages': '' } });
    const before = (await me.get('/me')).body;
    expect(before.about).toEqual({ role: null, focus: null });
    expect(before.settings.hiddenPages).toEqual([]);
    const r = await me.patch('/me', { about: { role: 'creator', focus: 'Painting' } });
    expect(r.body.about).toEqual({ role: 'creator', focus: 'Painting' });
    expect((await me.patch('/me', { about: { role: 'wizard', focus: null } })).status).toBe(400);
    const h = await me.patch('/me/settings', { hiddenPages: ['week'] });
    expect(h.body.settings).toMatchObject({ dayStart: '06:00', hiddenPages: ['week'] });
  });
});

describe('change password', () => {
  it('needs the current password and signs out other devices only', async () => {
    const a = app();
    const { accessToken, cookie } = await signup(a, 1);
    const other = await request(a)
      .post('/api/v1/auth/login')
      .send({ email: 'user1@example.com', password: 'correct horse battery' });
    const otherCookie = refreshCookie(other);

    const wrong = await request(a)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Cookie', cookie)
      .send({ current: 'nope', next: 'a new long password' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.fields.current).toBeTruthy();

    const ok = await request(a)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Cookie', cookie)
      .send({ current: 'correct horse battery', next: 'a new long password' });
    expect(ok.status).toBe(204);
    expect((await request(a).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(200);
    expect((await request(a).post('/api/v1/auth/refresh').set('Cookie', otherCookie)).status).toBe(401);
    const login = await request(a)
      .post('/api/v1/auth/login')
      .send({ email: 'user1@example.com', password: 'a new long password' });
    expect(login.status).toBe(200);
  });

  it('access tokens handed out before the change stop working; a refreshed one works', async () => {
    const a = app();
    const { accessToken, cookie } = await signup(a, 1);
    const other = await request(a)
      .post('/api/v1/auth/login')
      .send({ email: 'user1@example.com', password: 'correct horse battery' });
    const otherToken = other.body.accessToken as string;
    // Tokens carry their issue time in whole seconds: wait so the change lands in a later second.
    await new Promise((r) => setTimeout(r, 1100));
    await request(a)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Cookie', cookie)
      .send({ current: 'correct horse battery', next: 'a new long password' })
      .expect(204);
    const tasks = (t: string) => request(a).get('/api/v1/tasks').set('Authorization', `Bearer ${t}`);
    expect((await tasks(otherToken)).status).toBe(401);
    expect((await tasks(accessToken)).status).toBe(401);
    const fresh = await request(a).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect((await tasks(fresh.body.accessToken)).status).toBe(200);
  });
});

describe('export and delete account', () => {
  it('export has my data and nothing secret', async () => {
    const { me, other } = await twoUsers();
    await me.post('/tasks', { title: 'Mine' });
    await other.post('/tasks', { title: 'Theirs' });
    await me.post('/foods', { name: 'Paneer', protein: 18, kcal: 265 });
    const r = await me.get('/export');
    expect(r.status).toBe(200);
    expect(r.headers['content-disposition']).toMatch(/lock-in-export-/);
    expect(r.body.account.username).toBe('user_1');
    expect(r.body.tasks.map((t: { title: string }) => t.title)).toEqual(['Mine']);
    expect(r.body.foods[0]).toMatchObject({ name: 'Paneer', protein: 18 });
    const text = JSON.stringify(r.body);
    expect(text).not.toMatch(/passwordHash|tokenHash|userId/);
  });

  it('delete needs the exact phrase and password, then removes everything', async () => {
    const { me, other } = await twoUsers();
    await me.post('/tasks', { title: 'Mine' });
    await other.post('/tasks', { title: 'Theirs' });
    expect((await me.del('/account').send({ confirm: 'DELETE user_1', password: 'wrong' })).status).toBe(400);
    expect(
      (await me.del('/account').send({ confirm: 'delete me', password: 'correct horse battery' })).status,
    ).toBe(400);
    const r = await me.del('/account').send({ confirm: 'DELETE user_1', password: 'correct horse battery' });
    expect(r.status).toBe(204);
    expect(await User.countDocuments({ username: 'user_1' })).toBe(0);
    expect(await Task.countDocuments({ title: 'Mine' })).toBe(0);
    expect(await Task.countDocuments({ title: 'Theirs' })).toBe(1);
    const u2 = await User.findOne({ username: 'user_2' });
    expect(await RefreshToken.countDocuments({ userId: { $ne: u2!._id } })).toBe(0);
    // Its access token stops working at once (no orphan writes after deletion).
    expect((await me.get('/me')).status).toBe(401);
    expect((await me.post('/tasks', { title: 'Ghost' })).status).toBe(401);
  });

  it('unknown routes are still 404, not 401', async () => {
    const { anon } = await twoUsers();
    expect((await anon.get('/api/v1/nope')).status).toBe(404);
    expect((await anon.get('/api/v1/export')).status).toBe(401);
  });
});
