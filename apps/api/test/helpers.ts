import request from 'supertest';
import { createApp } from '../src/app.js';
import { testOutbox } from '../src/lib/mailer.js';

export const app = () => createApp();

export const newUser = (n = 1) => ({
  email: `user${n}@example.com`,
  password: 'correct horse battery',
  username: `user_${n}`,
  displayName: `User ${n}`,
  timezone: 'Asia/Kolkata',
});

export async function signup(a = app(), n = 1) {
  const res = await request(a).post('/api/v1/auth/signup').send(newUser(n));
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { res, accessToken: res.body.accessToken as string, cookie: refreshCookie(res) };
}

/** "lockin_rt=…" from a response's Set-Cookie header. */
export function refreshCookie(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const c = raw?.find((x) => x.startsWith('lockin_rt='));
  if (!c) throw new Error('no refresh cookie');
  return c.split(';')[0]!;
}

/** Pulls the token out of the newest email whose link matches the path. */
export function tokenFromMail(path: '/verify-email' | '/reset-password'): string {
  const mail = [...testOutbox].reverse().find((m) => m.text.includes(path));
  if (!mail) throw new Error(`no ${path} mail`);
  const m = mail.text.match(/token=([A-Za-z0-9_\-%]+)/);
  return decodeURIComponent(m![1]!);
}

/** Two signed-up users on one app, with small request helpers. */
export async function twoUsers() {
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

/** n signed-up users on one app: `[{ id, username, ...requestHelpers }]`. */
export async function people(n: number) {
  const a = app();
  const out = [];
  for (let i = 1; i <= n; i++) {
    const s = await signup(a, i);
    const t = s.accessToken;
    out.push({
      id: s.res.body.user.id as string,
      username: newUser(i).username,
      get: (p: string) => request(a).get(`/api/v1${p}`).set('Authorization', `Bearer ${t}`),
      post: (p: string, b?: object) =>
        request(a)
          .post(`/api/v1${p}`)
          .set('Authorization', `Bearer ${t}`)
          .send(b ?? {}),
      put: (p: string, b: object) =>
        request(a).put(`/api/v1${p}`).set('Authorization', `Bearer ${t}`).send(b),
      patch: (p: string, b: object) =>
        request(a).patch(`/api/v1${p}`).set('Authorization', `Bearer ${t}`).send(b),
      del: (p: string, b?: object) =>
        request(a)
          .delete(`/api/v1${p}`)
          .set('Authorization', `Bearer ${t}`)
          .send(b ?? {}),
    });
  }
  return out;
}
