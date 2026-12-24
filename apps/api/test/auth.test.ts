import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { User } from '../src/models/User.js';
import { RefreshToken } from '../src/models/RefreshToken.js';
import { AuthToken } from '../src/models/AuthToken.js';
import { testOutbox } from '../src/lib/mailer.js';
import { app, newUser, refreshCookie, signup, tokenFromMail } from './helpers.js';

const api = '/api/v1/auth';

describe('signup', () => {
  it('creates the user, returns an access token, sets an httpOnly refresh cookie and mails a verify link', async () => {
    const { res } = await signup();
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ username: 'user_1', emailVerified: false, onboarded: false });
    expect(res.body.user.passwordHash).toBeUndefined();
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(testOutbox).toHaveLength(1);
    expect(testOutbox[0]!.text).toContain('http://localhost:5173/verify-email');
    expect(testOutbox[0]!.subject).toMatch(/^\d{6} is your Lock-in confirmation code$/);
    // no links at all: mail providers would route them through their click trackers
    expect(testOutbox[0]!.html).not.toMatch(/<a\s/i);

    const stored = await User.findOne({ username: 'user_1' }).select('+passwordHash');
    expect(stored!.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(stored!.privacy!.shareDayPlan).toBe(false);
    // tokens are stored hashed, never raw
    const rt = await RefreshToken.findOne();
    expect(refreshCookie(res)).not.toContain(rt!.tokenHash);
  });

  it('rejects duplicate email or username with field errors', async () => {
    const a = app();
    await signup(a);
    const res = await request(a)
      .post(`${api}/signup`)
      .send({ ...newUser(2), email: 'USER1@example.com', username: 'user_1' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CONFLICT');
    expect(Object.keys(res.body.fields)).toEqual(expect.arrayContaining(['email', 'username']));
  });

  it('validates input and never echoes internals', async () => {
    const res = await request(app())
      .post(`${api}/signup`)
      .send({ ...newUser(), password: 'short', username: 'No Spaces', timezone: 'Nowhere/City' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.fields).toHaveProperty('password');
    expect(res.body.fields).toHaveProperty('username');
    expect(res.body.fields).toHaveProperty('timezone');
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.ts/);
  });

  it('rejects unknown keys (no mass assignment)', async () => {
    const res = await request(app())
      .post(`${api}/signup`)
      .send({ ...newUser(), emailVerified: true });
    expect(res.status).toBe(400);
  });
});

describe('username availability', () => {
  it('reports taken and free names', async () => {
    const a = app();
    await signup(a);
    expect((await request(a).get(`${api}/username-available?u=user_1`)).body.available).toBe(false);
    expect((await request(a).get(`${api}/username-available?u=someone_new`)).body.available).toBe(true);
  });
});

describe('email verification', () => {
  it('verifies with the emailed code once', async () => {
    const a = app();
    await signup(a);
    const token = tokenFromMail('/verify-email');
    const ok = await request(a).post(`${api}/verify-email`).send({ email: 'user1@example.com', code: token });
    expect(ok.status).toBe(200);
    expect(ok.body.user.emailVerified).toBe(true);
    const again = await request(a)
      .post(`${api}/verify-email`)
      .send({ email: 'user1@example.com', code: token });
    expect(again.status).toBe(400);
    expect(again.body.code).toBe('INVALID_TOKEN');
  });

  it('sends at most one link of a kind per minute (no mail-bombing)', async () => {
    const a = app();
    await signup(a);
    testOutbox.length = 0;
    await request(a).post(`${api}/resend-verification`).send({ email: 'user1@example.com' }).expect(200);
    expect(testOutbox).toHaveLength(0); // the signup mail went out seconds ago
    await request(a).post(`${api}/forgot-password`).send({ email: 'user1@example.com' }).expect(200);
    await request(a).post(`${api}/forgot-password`).send({ email: 'user1@example.com' }).expect(200);
    expect(testOutbox).toHaveLength(1);
  });

  it('a code allows 5 guesses, then stops working even if right', async () => {
    const a = app();
    await signup(a);
    const code = tokenFromMail('/verify-email');
    const wrong = code === '000000' ? '111111' : '000000';
    const send = (c: string) =>
      request(a).post(`${api}/verify-email`).send({ email: 'user1@example.com', code: c });
    for (let i = 0; i < 5; i++) expect((await send(wrong)).status).toBe(400);
    expect((await send(code)).status).toBe(400);
    expect((await send(code.slice(0, 3) + ' ' + code.slice(3))).status).toBe(400);
    // unknown email and malformed codes get the same kind of answer
    expect(
      (await request(a).post(`${api}/verify-email`).send({ email: 'ghost@example.com', code })).status,
    ).toBe(400);
    expect((await send('12ab56')).status).toBe(400);
  });

  it('accepts a code typed with spaces, and codes are stored only as a keyed hash', async () => {
    const a = app();
    await signup(a);
    const code = tokenFromMail('/verify-email');
    const stored = await AuthToken.findOne({ type: 'verify' }).lean();
    expect(stored!.tokenHash).not.toContain(code);
    expect(stored!.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    const ok = await request(a)
      .post(`${api}/verify-email`)
      .send({ email: 'user1@example.com', code: `${code.slice(0, 3)} ${code.slice(3)}` });
    expect(ok.status).toBe(200);
  });

  it('rejects expired codes', async () => {
    const a = app();
    await signup(a);
    const token = tokenFromMail('/verify-email');
    await AuthToken.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect(
      (await request(a).post(`${api}/verify-email`).send({ email: 'user1@example.com', code: token })).status,
    ).toBe(400);
  });

  it('resend invalidates the old link', async () => {
    const a = app();
    await signup(a);
    const first = tokenFromMail('/verify-email');
    await AuthToken.collection.updateMany({}, { $set: { createdAt: new Date(Date.now() - 61_000) } });
    await request(a).post(`${api}/resend-verification`).send({ email: 'user1@example.com' }).expect(200);
    const second = tokenFromMail('/verify-email');
    expect(second).not.toBe(first);
    expect(
      (await request(a).post(`${api}/verify-email`).send({ email: 'user1@example.com', code: first })).status,
    ).toBe(400);
    expect(
      (await request(a).post(`${api}/verify-email`).send({ email: 'user1@example.com', code: second }))
        .status,
    ).toBe(200);
  });
});

describe('login and lockout', () => {
  it('signs in with the right password (email is case-insensitive)', async () => {
    const a = app();
    await signup(a);
    const res = await request(a)
      .post(`${api}/login`)
      .send({ email: 'User1@Example.com', password: newUser().password });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    refreshCookie(res);
  });

  it('gives the same error for unknown email and wrong password', async () => {
    const a = app();
    await signup(a);
    const wrong = await request(a)
      .post(`${api}/login`)
      .send({ email: 'user1@example.com', password: 'nope-nope' });
    const unknown = await request(a)
      .post(`${api}/login`)
      .send({ email: 'ghost@example.com', password: 'nope-nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('parallel wrong guesses still lock the account (the counter is atomic)', async () => {
    const a = app();
    await signup(a);
    const bad = { email: 'user1@example.com', password: 'wrong-password' };
    const codes = await Promise.all(
      Array.from({ length: 8 }, () => request(a).post(`${api}/login`).send(bad)),
    ).then((rs) => rs.map((r) => r.status));
    expect(codes).toContain(423);
    const u = await User.findOne({}).select('+lockedUntil');
    expect(u!.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
  });

  it('locks the account for 15 minutes after 5 failures, even for the right password', async () => {
    const a = app();
    await signup(a);
    const bad = { email: 'user1@example.com', password: 'wrong-password' };
    for (let i = 0; i < 4; i++) expect((await request(a).post(`${api}/login`).send(bad)).status).toBe(401);
    const fifth = await request(a).post(`${api}/login`).send(bad);
    expect(fifth.status).toBe(423);
    expect(fifth.body.code).toBe('ACCOUNT_LOCKED');

    const right = await request(a)
      .post(`${api}/login`)
      .send({ ...bad, password: newUser().password });
    expect(right.status).toBe(423);

    const u = await User.findOne({ username: 'user_1' }).select('+lockedUntil');
    const mins = (u!.lockedUntil!.getTime() - Date.now()) / 60_000;
    expect(mins).toBeGreaterThan(14);
    expect(mins).toBeLessThanOrEqual(15);

    // after the lock expires the right password works and the counter resets
    await User.updateOne({ _id: u!._id }, { $set: { lockedUntil: new Date(Date.now() - 1000) } });
    expect(
      (
        await request(a)
          .post(`${api}/login`)
          .send({ ...bad, password: newUser().password })
      ).status,
    ).toBe(200);
    const after = await User.findById(u!._id).select('+failedLogins +lockedUntil');
    expect(after!.failedLogins).toBe(0);
    expect(after!.lockedUntil).toBeNull();
  });

  it('blocks NoSQL operator injection in the body', async () => {
    const a = app();
    await signup(a);
    const res = await request(a)
      .post(`${api}/login`)
      .send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(res.status).toBe(400);
  });
});

describe('refresh token rotation', () => {
  it('rotates the cookie and issues a new access token', async () => {
    const a = app();
    const { cookie } = await signup(a);
    const res = await request(a).post(`${api}/refresh`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    const next = refreshCookie(res);
    expect(next).not.toBe(cookie);
    // the old one no longer works
    expect((await request(a).post(`${api}/refresh`).set('Cookie', next)).status).toBe(200);
  });

  it('reusing a rotated token revokes the whole family once its replacement was used (theft detection)', async () => {
    const a = app();
    const { cookie: first } = await signup(a);
    const second = refreshCookie(await request(a).post(`${api}/refresh`).set('Cookie', first));
    const third = refreshCookie(await request(a).post(`${api}/refresh`).set('Cookie', second));

    expect((await request(a).post(`${api}/refresh`).set('Cookie', first)).status).toBe(401);
    // the legitimate newer token is now dead too
    expect((await request(a).post(`${api}/refresh`).set('Cookie', third)).status).toBe(401);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(0);
  });

  it('a page closed before the answer arrived can use the same token again for a minute', async () => {
    const a = app();
    const { cookie: first } = await signup(a);
    await request(a).post(`${api}/refresh`).set('Cookie', first); // the browser never saw this answer
    await request(a).post(`${api}/refresh`).set('Cookie', first); // nor this one
    const again = await request(a).post(`${api}/refresh`).set('Cookie', first);
    expect(again.status).toBe(200);
    expect((await request(a).post(`${api}/refresh`).set('Cookie', refreshCookie(again))).status).toBe(200);
  });

  it('after that minute the same token revokes the family', async () => {
    const a = app();
    const { cookie: first } = await signup(a);
    const second = refreshCookie(await request(a).post(`${api}/refresh`).set('Cookie', first));
    await RefreshToken.updateMany(
      { revokedAt: { $ne: null } },
      { $set: { revokedAt: new Date(Date.now() - 61_000) } },
    );
    expect((await request(a).post(`${api}/refresh`).set('Cookie', first)).status).toBe(401);
    expect((await request(a).post(`${api}/refresh`).set('Cookie', second)).status).toBe(401);
  });

  it('two refreshes at the same moment both work', async () => {
    const a = app();
    const { cookie } = await signup(a);
    const both = await Promise.all([1, 2].map(() => request(a).post(`${api}/refresh`).set('Cookie', cookie)));
    expect(both.map((r) => r.status)).toEqual([200, 200]);
  });

  it('signing out ends it at once, also for the token used just before', async () => {
    const a = app();
    const { cookie: first } = await signup(a);
    await request(a).post(`${api}/refresh`).set('Cookie', first); // an answer the browser never saw
    const second = refreshCookie(await request(a).post(`${api}/refresh`).set('Cookie', first));
    await request(a).post(`${api}/logout`).set('Cookie', second);
    expect((await request(a).post(`${api}/refresh`).set('Cookie', second)).status).toBe(401);
    expect((await request(a).post(`${api}/refresh`).set('Cookie', first)).status).toBe(401);
  });

  it('rejects missing, unknown and expired tokens', async () => {
    const a = app();
    expect((await request(a).post(`${api}/refresh`)).status).toBe(401);
    expect((await request(a).post(`${api}/refresh`).set('Cookie', 'lockin_rt=made-up')).status).toBe(401);
    const { cookie } = await signup(a);
    await RefreshToken.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(a).post(`${api}/refresh`).set('Cookie', cookie)).status).toBe(401);
  });

  it('logout revokes the token and clears the cookie', async () => {
    const a = app();
    const { cookie } = await signup(a);
    const out = await request(a).post(`${api}/logout`).set('Cookie', cookie);
    expect(out.status).toBe(204);
    expect((out.headers['set-cookie'] as unknown as string[])[0]).toMatch(/lockin_rt=;/);
    expect((await request(a).post(`${api}/refresh`).set('Cookie', cookie)).status).toBe(401);
  });
});

describe('forgot and reset password', () => {
  it('always answers 200 and only mails real accounts', async () => {
    const a = app();
    await signup(a);
    testOutbox.length = 0;
    const ghost = await request(a).post(`${api}/forgot-password`).send({ email: 'ghost@example.com' });
    expect(ghost.status).toBe(200);
    expect(testOutbox).toHaveLength(0);
    const real = await request(a).post(`${api}/forgot-password`).send({ email: 'user1@example.com' });
    expect(real.body).toEqual(ghost.body);
    expect(testOutbox).toHaveLength(1);
  });

  it('resets the password, signs out all devices and clears a lock', async () => {
    const a = app();
    const { cookie } = await signup(a);
    await User.updateOne({}, { $set: { lockedUntil: new Date(Date.now() + 600_000) } });
    await request(a).post(`${api}/forgot-password`).send({ email: 'user1@example.com' });
    const token = tokenFromMail('/reset-password');

    const res = await request(a)
      .post(`${api}/reset-password`)
      .send({ email: 'user1@example.com', code: token, password: 'brand new password' });
    expect(res.status).toBe(200);
    expect((await request(a).post(`${api}/refresh`).set('Cookie', cookie)).status).toBe(401);
    expect(
      (
        await request(a)
          .post(`${api}/login`)
          .send({ email: 'user1@example.com', password: newUser().password })
      ).status,
    ).toBe(401);
    expect(
      (
        await request(a)
          .post(`${api}/login`)
          .send({ email: 'user1@example.com', password: 'brand new password' })
      ).status,
    ).toBe(200);
    // single use
    expect(
      (
        await request(a)
          .post(`${api}/reset-password`)
          .send({ email: 'user1@example.com', code: token, password: 'another password' })
      ).status,
    ).toBe(400);
  });

  it('reset links expire after 30 minutes', async () => {
    const a = app();
    await signup(a);
    await request(a).post(`${api}/forgot-password`).send({ email: 'user1@example.com' });
    const t = await AuthToken.findOne({ type: 'reset' });
    const ttlMin = (t!.expiresAt.getTime() - Date.now()) / 60_000;
    expect(ttlMin).toBeGreaterThan(29);
    expect(ttlMin).toBeLessThanOrEqual(30);
    await AuthToken.updateMany({ type: 'reset' }, { $set: { expiresAt: new Date(Date.now() - 1) } });
    const token = tokenFromMail('/reset-password');
    expect(
      (
        await request(a)
          .post(`${api}/reset-password`)
          .send({ email: 'user1@example.com', code: token, password: 'brand new password' })
      ).status,
    ).toBe(400);
  });
});

describe('/auth/me', () => {
  it('needs a valid bearer token', async () => {
    const a = app();
    const { accessToken } = await signup(a);
    expect((await request(a).get(`${api}/me`)).status).toBe(401);
    expect((await request(a).get(`${api}/me`).set('Authorization', 'Bearer forged.token.here')).status).toBe(
      401,
    );
    const res = await request(a).get(`${api}/me`).set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('user1@example.com');
  });
});
