import { describe, expect, it } from 'vitest';
import { addDays, mondayOf, nowIn } from '@lockin/shared';
import { people } from './helpers.js';
import { User } from '../src/models/User.js';
import { Friendship } from '../src/models/Friendship.js';
import { Group } from '../src/models/Group.js';
import { DailyScore } from '../src/models/DailyScore.js';

const today = () => nowIn('Asia/Kolkata').date;
const verifyAll = () => User.updateMany({}, { $set: { emailVerified: true } });

async function befriend(a: Awaited<ReturnType<typeof people>>[number], b: typeof a) {
  const r = await a.post('/friends/requests', { username: b.username });
  expect(r.status).toBe(201);
  expect((await b.post(`/friends/requests/${r.body.id}/accept`)).status).toBe(200);
}

describe('search', () => {
  it('finds verified, non-private people by username or name, never yourself', async () => {
    const [a, b, c, d] = await people(4);
    await verifyAll();
    await c!.patch('/me/privacy', { profile: 'private' });
    await User.updateOne({ _id: d!.id }, { $set: { emailVerified: false } });
    const res = await a!.get('/users/search?q=user');
    expect(res.status).toBe(200);
    expect(res.body.items.map((u: { username: string }) => u.username)).toEqual([b!.username]);
    expect(res.body.items[0]).toEqual({
      id: b!.id,
      username: 'user_2',
      displayName: 'User 2',
      avatarUrl: null,
      lock: 'brass',
      relation: 'none',
      requestId: null,
    });
    const r = await a!.post('/friends/requests', { username: 'user_2' });
    expect((await a!.get('/users/search?q=user')).body.items[0]).toMatchObject({
      relation: 'request_sent',
      requestId: r.body.id,
    });
    await b!.post(`/friends/requests/${r.body.id}/accept`);
    expect((await a!.get('/users/search?q=user')).body.items[0].relation).toBe('friends');
    expect((await a!.get('/users/search?q=@user_2')).body.items).toHaveLength(1);
    expect((await a!.get('/users/search?q=.*')).body.items).toHaveLength(0); // regex is escaped
    expect((await a!.get('/users/search?q=')).status).toBe(400);
  });

  it('hides people in a block either way', async () => {
    const [a, b] = await people(2);
    await verifyAll();
    await b!.post(`/friends/${a!.id}/block`);
    expect((await a!.get('/users/search?q=user')).body.items).toHaveLength(0);
    expect((await b!.get('/users/search?q=user')).body.items).toHaveLength(0);
  });
});

describe('friend requests', () => {
  it('send → accept → listed on both sides → unfriend', async () => {
    const [a, b] = await people(2);
    const sent = await a!.post('/friends/requests', { username: 'USER_2' });
    expect(sent.status).toBe(201);
    expect((await a!.post('/friends/requests', { username: 'user_2' })).status).toBe(409);
    expect((await a!.get('/friends/requests?direction=out')).body.items[0].user.username).toBe('user_2');
    const incoming = (await b!.get('/friends/requests')).body.items;
    expect(incoming).toHaveLength(1);
    expect(incoming[0]).toMatchObject({ id: sent.body.id, direction: 'in', user: { username: 'user_1' } });

    // only the person asked can accept
    expect((await a!.post(`/friends/requests/${sent.body.id}/accept`)).status).toBe(404);
    expect((await b!.post(`/friends/requests/${sent.body.id}/accept`)).status).toBe(200);
    expect((await a!.get('/friends')).body.items[0].user.username).toBe('user_2');
    expect((await b!.get('/friends')).body.items[0].user.username).toBe('user_1');
    expect((await b!.post('/friends/requests', { username: 'user_1' })).status).toBe(409);

    expect((await b!.del(`/friends/${a!.id}`)).status).toBe(204);
    expect((await a!.get('/friends')).body.items).toHaveLength(0);
  });

  it('asking someone who already asked you accepts their request', async () => {
    const [a, b] = await people(2);
    await a!.post('/friends/requests', { username: 'user_2' });
    const r = await b!.post('/friends/requests', { username: 'user_1' });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('accepted');
    expect(await Friendship.countDocuments()).toBe(1);
  });

  it('decline, cancel, and sending again after a decline', async () => {
    const [a, b] = await people(2);
    const r1 = await a!.post('/friends/requests', { username: 'user_2' });
    expect((await b!.post(`/friends/requests/${r1.body.id}/decline`)).status).toBe(204);
    expect((await b!.get('/friends/requests')).body.items).toHaveLength(0);
    const r2 = await a!.post('/friends/requests', { username: 'user_2' });
    expect(r2.status).toBe(201);
    expect((await b!.del(`/friends/requests/${r2.body.id}`)).status).toBe(404); // not theirs to cancel
    expect((await a!.del(`/friends/requests/${r2.body.id}`)).status).toBe(204);
    expect(await Friendship.countDocuments()).toBe(0);
  });

  it('cannot add yourself, unknown people or private profiles', async () => {
    const [a, b] = await people(2);
    expect((await a!.post('/friends/requests', { username: 'user_1' })).status).toBe(400);
    expect((await a!.post('/friends/requests', { username: 'nobody' })).status).toBe(404);
    await b!.patch('/me/privacy', { profile: 'private' });
    expect((await a!.post('/friends/requests', { username: 'user_2' })).status).toBe(404);
    // …but a private person can still send requests
    expect((await b!.post('/friends/requests', { username: 'user_1' })).status).toBe(201);
  });

  it('blocking ends the friendship and hides each from the other; unblock', async () => {
    const [a, b] = await people(2);
    await befriend(a!, b!);
    expect((await a!.post(`/friends/${b!.id}/block`)).status).toBe(204);
    expect((await b!.get('/friends')).body.items).toHaveLength(0);
    expect((await b!.get('/users/user_1')).status).toBe(404);
    expect((await b!.post('/friends/requests', { username: 'user_1' })).status).toBe(404);
    expect((await a!.get('/friends/blocked')).body.items[0].username).toBe('user_2');
    // b blocking back doesn't remove a's block or reveal it
    expect((await b!.post(`/friends/${a!.id}/block`)).status).toBe(204);
    expect((await b!.del(`/friends/${a!.id}/block`)).status).toBe(204);
    expect((await b!.get('/users/user_1')).status).toBe(404);
    expect((await a!.del(`/friends/${b!.id}/block`)).status).toBe(204);
    expect((await b!.get('/users/user_1')).status).toBe(200);
  });
});

describe('profiles and privacy', () => {
  it('"friends" profile: strangers see only name and picture; friends see shared stats', async () => {
    const [a, b] = await people(2);
    await b!.patch('/me', { bio: 'Studying for finals' });
    await b!.put('/me/main-goal', { title: 'Pass finals' });
    await b!.put(`/days/${today()}`, {
      blocks: [
        { title: 'Read', plannedMin: 60, status: 'done' },
        { title: 'Gym', plannedMin: 60, status: 'pending' },
      ],
    });

    const stranger = (await a!.get('/users/user_2')).body;
    expect(stranger).toMatchObject({
      username: 'user_2',
      relation: 'none',
      canSeeStats: false,
      bio: null,
      stats: {},
    });

    await befriend(a!, b!);
    const friend = (await a!.get('/users/user_2')).body;
    expect(friend).toMatchObject({
      relation: 'friends',
      canSeeStats: true,
      bio: 'Studying for finals',
      friendCount: 1,
    });
    expect(friend.stats.today).toEqual({ date: today(), score: 50 });
    expect(friend.stats.mainGoal.title).toBe('Pass finals');
    expect(friend.stats.streak).toBeDefined();
    expect(friend.stats.heatmap).toEqual([{ date: today(), score: 50 }]);
    expect(friend.stats.streakAt).toBe(60); // the line their locked days are measured against

    await b!.patch('/me/privacy', { showDayScore: false, showMainGoal: false, showHeatmap: false });
    const limited = (await a!.get('/users/user_2')).body.stats;
    expect(limited.today).toBeUndefined();
    expect(limited.mainGoal).toBeUndefined();
    expect(limited.heatmap).toBeUndefined();
    expect(limited.streakAt).toBeUndefined();
    expect(limited.streak).toBeDefined();
  });

  it('public profiles show stats to anyone; private ones are hidden from non-friends', async () => {
    const [a, b] = await people(2);
    await b!.patch('/me/privacy', { profile: 'public' });
    expect((await a!.get('/users/user_2')).body.canSeeStats).toBe(true);
    await b!.patch('/me/privacy', { profile: 'private' });
    expect((await a!.get('/users/user_2')).status).toBe(404);
    expect((await b!.get('/users/user_2')).body.relation).toBe('self');
  });

  it('what they work on and their country follow the same rules', async () => {
    const [a, b] = await people(2);
    await b!.patch('/me', { country: 'IN', about: { role: 'student', focus: 'JEE' } });
    const see = async () => (await a!.get('/users/user_2')).body;
    expect((await see()).country).toBeNull();
    expect((await see()).stats.about).toBeUndefined();
    await befriend(a!, b!);
    expect(await see()).toMatchObject({
      country: 'IN',
      stats: { about: { role: 'student', focus: 'JEE' } },
    });
    await b!.patch('/me/privacy', { showAbout: false });
    expect((await see()).stats.about).toBeUndefined();
    expect((await b!.get('/users/user_2')).body.stats.about.focus).toBe('JEE'); // you see your own
  });

  it('report: friends see each day so far, unless the daily history is switched off', async () => {
    const [a, b] = await people(2);
    await User.collection.updateMany({}, { $set: { createdAt: new Date(Date.now() - 90 * 86_400_000) } });
    const score = (date: string, s: number) =>
      DailyScore.create({ userId: b!.id, date, score: s, credit: 1, total: 1, done: 1 });
    await score(today(), 80);
    await score(addDays(mondayOf(today()), -2), 40);
    const url = '/users/user_2/report?period=week';
    expect((await a!.get(url)).status).toBe(404); // not friends yet
    await befriend(a!, b!);

    const rep = (await a!.get(url)).body;
    expect(rep).toMatchObject({
      period: 'week',
      from: mondayOf(today()),
      to: today(),
      summary: { average: 80, activeDays: 1, best: { date: today(), score: 80 } },
      previous: { average: 40, activeDays: 1 },
    });
    expect(rep.days.at(-1)).toEqual({ date: today(), score: 80 });
    expect((await a!.get('/users/user_2/report?period=month')).body.from).toBe(`${today().slice(0, 7)}-01`);
    expect((await a!.get('/users/user_2/report?period=all')).status).toBe(400);

    // Today's score has its own switch, so it is left out of the history too.
    await b!.patch('/me/privacy', { showDayScore: false });
    expect((await a!.get(url)).body.summary.activeDays).toBe(0);
    const heat = (await a!.get('/users/user_2')).body.stats.heatmap as Array<{ date: string }>;
    expect(heat.map((d) => d.date)).not.toContain(today());
    expect((await b!.get(url)).body.summary.activeDays).toBe(1);

    await b!.patch('/me/privacy', { showDayScore: true, showHeatmap: false });
    expect((await a!.get(url)).status).toBe(404);
    await b!.patch('/me/privacy', { showHeatmap: true });
    await b!.post(`/friends/${a!.id}/block`);
    expect((await a!.get(url)).status).toBe(404);
  });

  it('shows pending request ids and groups in common', async () => {
    const [a, b] = await people(2);
    const r = await a!.post('/friends/requests', { username: 'user_2' });
    expect((await a!.get('/users/user_2')).body).toMatchObject({
      relation: 'request_sent',
      requestId: r.body.id,
    });
    expect((await b!.get('/users/user_1')).body).toMatchObject({
      relation: 'request_received',
      requestId: r.body.id,
    });
    const g = await a!.post('/groups', { name: 'Crew' });
    await b!.post(`/groups/join/${g.body.inviteCode}`);
    expect((await a!.get('/users/user_2')).body.groupsInCommon).toEqual([{ id: g.body.id, name: 'Crew' }]);
  });

  it('day plan is shared only with friends, only when turned on, and never notes', async () => {
    const [a, b] = await people(2);
    const D = today();
    await b!.put(`/days/${D}`, { blocks: [{ title: 'Deep work', plannedMin: 90, notes: 'secret' }] });
    await befriend(a!, b!);
    expect((await a!.get(`/users/user_2/day/${D}`)).status).toBe(404);
    await b!.patch('/me/privacy', { shareDayPlan: true });
    const day = await a!.get(`/users/user_2/day/${D}`);
    expect(day.status).toBe(200);
    expect(day.body.blocks[0]).toEqual({
      title: 'Deep work',
      plannedMin: 90,
      fixedStart: null,
      status: 'pending',
      category: null,
    });
    expect(JSON.stringify(day.body)).not.toContain('secret');
    // The day's score follows the "show day score" switch, even inside a shared plan.
    await DailyScore.updateOne({ userId: b!.id, date: D }, { $set: { score: 77 } });
    expect((await a!.get(`/users/user_2/day/${D}`)).body.score).toBe(77);
    await b!.patch('/me/privacy', { showDayScore: false });
    expect((await a!.get(`/users/user_2/day/${D}`)).body.score).toBeNull();
    expect((await b!.get(`/users/user_2/day/${D}`)).body.score).toBe(77);
    await a!.del(`/friends/${b!.id}`);
    expect((await a!.get(`/users/user_2/day/${D}`)).status).toBe(404);
  });
});

describe('groups', () => {
  it('create, preview invite, join, see members, leave', async () => {
    const [a, b, c] = await people(3);
    const g = await a!.post('/groups', { name: 'Library crew', description: 'Weekday study' });
    expect(g.status).toBe(201);
    expect(g.body).toMatchObject({ name: 'Library crew', role: 'owner', memberCount: 1 });
    expect(g.body.inviteCode).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);

    const code = g.body.inviteCode.toLowerCase();
    expect((await b!.get(`/groups/invite/${code}`)).body).toMatchObject({
      name: 'Library crew',
      memberCount: 1,
      full: false,
      alreadyMember: false,
    });
    expect((await b!.get(`/groups/${g.body.id}`)).status).toBe(404); // not a member yet
    expect((await b!.post(`/groups/join/${code}`)).status).toBe(201);
    expect((await b!.post(`/groups/join/${code}`)).status).toBe(200); // joining twice is harmless

    const detail = (await b!.get(`/groups/${g.body.id}`)).body;
    expect(detail.role).toBe('member');
    expect(
      detail.members.map((m: { user: { username: string }; role: string }) => [m.user.username, m.role]),
    ).toEqual([
      ['user_1', 'owner'],
      ['user_2', 'member'],
    ]);
    expect((await c!.get('/groups')).body.items).toHaveLength(0);
    expect((await b!.get('/groups')).body.items).toHaveLength(1);

    expect((await b!.post(`/groups/${g.body.id}/leave`)).status).toBe(204);
    expect((await b!.get('/groups')).body.items).toHaveLength(0);
  });

  it('only the owner can rename, rotate the code, remove members or delete', async () => {
    const [a, b] = await people(2);
    const g = (await a!.post('/groups', { name: 'Crew' })).body;
    await b!.post(`/groups/join/${g.inviteCode}`);
    expect((await b!.patch(`/groups/${g.id}`, { name: 'Mine now' })).status).toBe(403);
    expect((await b!.post(`/groups/${g.id}/invite-code/rotate`)).status).toBe(403);
    expect((await b!.del(`/groups/${g.id}`)).status).toBe(403);

    expect((await a!.patch(`/groups/${g.id}`, { name: 'Crew 2' })).body.name).toBe('Crew 2');
    const rotated = (await a!.post(`/groups/${g.id}/invite-code/rotate`)).body.inviteCode;
    expect(rotated).not.toBe(g.inviteCode);
    expect((await b!.get(`/groups/invite/${g.inviteCode}`)).status).toBe(404);

    const after = await a!.del(`/groups/${g.id}/members/${b!.id}`);
    expect(after.body.memberCount).toBe(1);
    // Removing someone changes the code, so they can't rejoin with the link they had.
    expect(after.body.inviteCode).not.toBe(rotated);
    expect((await b!.post(`/groups/join/${rotated}`)).status).toBe(404);
    expect((await a!.del(`/groups/${g.id}/members/${a!.id}`)).status).toBe(400);
    expect((await a!.del(`/groups/${g.id}`)).status).toBe(204);
    expect(await Group.countDocuments()).toBe(0);
  });

  it('when the owner leaves, the longest member takes over; last one out deletes the group', async () => {
    const [a, b, c] = await people(3);
    const g = (await a!.post('/groups', { name: 'Crew' })).body;
    await b!.post(`/groups/join/${g.inviteCode}`);
    await c!.post(`/groups/join/${g.inviteCode}`);
    await a!.post(`/groups/${g.id}/leave`);
    expect((await b!.get(`/groups/${g.id}`)).body.role).toBe('owner');
    await b!.post(`/groups/${g.id}/members/${c!.id}/make-owner`);
    expect((await c!.get(`/groups/${g.id}`)).body.role).toBe('owner');
    expect((await b!.get(`/groups/${g.id}`)).body.role).toBe('member');
    await b!.post(`/groups/${g.id}/leave`);
    await c!.post(`/groups/${g.id}/leave`);
    expect(await Group.countDocuments()).toBe(0);
  });

  it('people leaving at the same moment never undo each other', async () => {
    const crowd = await people(6);
    const [owner, ...rest] = crowd;
    const g = (await owner!.post('/groups', { name: 'Crew' })).body;
    for (const p of rest) await p!.post(`/groups/join/${g.inviteCode}`);
    const codes = await Promise.all(rest.slice(0, 4).map((p) => p!.post(`/groups/${g.id}/leave`)));
    expect(codes.map((r) => r.status)).toEqual([204, 204, 204, 204]);
    const left = await Group.findById(g.id).lean();
    expect(left!.members.map((m) => String(m.userId)).sort()).toEqual([owner!.id, rest[4]!.id].sort());
  });

  it('a full group refuses new members', async () => {
    const [a, b] = await people(2);
    const g = (await a!.post('/groups', { name: 'Crew' })).body;
    const filler = Array.from({ length: 49 }, () => ({
      userId: new User()._id,
      role: 'member',
      joinedAt: new Date(),
    }));
    await Group.updateOne({ _id: g.id }, { $push: { members: { $each: filler } } });
    expect((await b!.get(`/groups/invite/${g.inviteCode}`)).body.full).toBe(true);
    expect((await b!.post(`/groups/join/${g.inviteCode}`)).status).toBe(400);
    expect((await b!.post('/groups/join/ZZZZZZ')).status).toBe(404);
  });
});

describe('deleting an account cleans up social data', () => {
  it('removes friendships and hands groups on', async () => {
    const [a, b] = await people(2);
    await befriend(a!, b!);
    const g = (await a!.post('/groups', { name: 'Crew' })).body;
    await b!.post(`/groups/join/${g.inviteCode}`);
    const exp = (await a!.get('/export')).body;
    expect(exp.groups[0]).toMatchObject({ name: 'Crew', youOwnIt: true, memberCount: 2 });
    expect(exp.friendships).toHaveLength(1);
    expect(
      (await a!.del('/account', { confirm: 'DELETE user_1', password: 'correct horse battery' })).status,
    ).toBe(204);
    expect(await Friendship.countDocuments()).toBe(0);
    const left = (await b!.get(`/groups/${g.id}`)).body;
    expect(left).toMatchObject({ role: 'owner', memberCount: 1 });
  });
});
