import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from './helpers.js';
import { stripMongoOperators } from '../src/middleware/sanitize.js';
import { loadEnv } from '../src/config/env.js';

describe('app hardening', () => {
  it('/health reports db status', async () => {
    const res = await request(app()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, db: 'up' });
    expect((await request(app()).get('/api/v1/health')).status).toBe(200);
  });

  it('sets security headers and hides Express', async () => {
    const res = await request(app()).get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
  });

  it('only allows CORS from APP_ORIGIN', async () => {
    const good = await request(app()).get('/health').set('Origin', 'http://localhost:5173');
    expect(good.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(good.headers['access-control-allow-credentials']).toBe('true');
    const bad = await request(app()).get('/health').set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns the standard error shape for unknown routes, bad JSON and huge bodies', async () => {
    const nf = await request(app()).get('/api/v1/nope');
    expect(nf.status).toBe(404);
    expect(nf.body).toEqual({ code: 'NOT_FOUND', message: expect.any(String) });

    const bad = await request(app())
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('VALIDATION_ERROR');
    expect(bad.text).not.toMatch(/SyntaxError|node_modules/);

    const big = await request(app())
      .post('/api/v1/auth/login')
      .send({ email: 'a@b.co', password: 'x'.repeat(300_000) });
    expect(big.status).toBe(413);
    expect(big.body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('serves OpenAPI docs', async () => {
    const res = await request(app()).get('/api/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.paths['/auth/signup'].post.requestBody).toBeDefined();
    expect((await request(app()).get('/api/docs/')).status).toBe(200);
  });

  it('rate limits everything under /api/v1, and password routes more strictly', async () => {
    const { resetEnvCache } = await import('../src/config/env.js');
    const prev = { ...process.env };
    Object.assign(process.env, { API_RATE_LIMIT_MAX: '5', AUTH_RATE_LIMIT_MAX: '2' });
    resetEnvCache();
    try {
      const a = app();
      const codes: number[] = [];
      for (let i = 0; i < 6; i++)
        codes.push((await request(a).get('/api/v1/auth/username-available?u=abc')).status);
      expect(codes.slice(0, 5).every((c) => c === 200)).toBe(true);
      expect(codes[5]).toBe(429);
      const b = app();
      for (let i = 0; i < 2; i++) await request(b).post('/api/v1/auth/change-password').send({});
      expect((await request(b).post('/api/v1/auth/change-password').send({})).status).toBe(429);
      expect((await request(b).delete('/api/v1/account').send({})).status).toBe(429);
    } finally {
      process.env = prev;
      resetEnvCache();
    }
  });

  it('API docs can be switched off (the default in production)', async () => {
    const { resetEnvCache, loadEnv } = await import('../src/config/env.js');
    const base = { MONGODB_URI: 'x', JWT_ACCESS_SECRET: 'x'.repeat(32), COOKIE_SECURE: 'true' };
    expect(loadEnv({ ...base, NODE_ENV: 'production' }).apiDocs).toBe(false);
    expect(loadEnv({ ...base, NODE_ENV: 'production', API_DOCS: 'true' }).apiDocs).toBe(true);
    expect(loadEnv({ ...base, NODE_ENV: 'development' }).apiDocs).toBe(true);
    expect(() => loadEnv({ ...base, CRON_SECRET: 'short' })).toThrow(/CRON_SECRET/);
    process.env.API_DOCS = 'false';
    resetEnvCache();
    try {
      expect((await request(app()).get('/api/openapi.json')).status).toBe(404);
    } finally {
      delete process.env.API_DOCS;
      resetEnvCache();
    }
  });

  it('rate limits auth routes', async () => {
    const prev = process.env.AUTH_RATE_LIMIT_MAX;
    process.env.AUTH_RATE_LIMIT_MAX = '3';
    const { resetEnvCache } = await import('../src/config/env.js');
    resetEnvCache();
    try {
      const a = app();
      const body = { email: 'x@example.com', password: 'whatever1' };
      for (let i = 0; i < 3; i++) await request(a).post('/api/v1/auth/login').send(body);
      const res = await request(a).post('/api/v1/auth/login').send(body);
      expect(res.status).toBe(429);
      expect(res.body.code).toBe('RATE_LIMITED');
    } finally {
      process.env.AUTH_RATE_LIMIT_MAX = prev;
      resetEnvCache();
    }
  });
});

describe('sanitize', () => {
  it('strips $-operators, dotted keys and prototype keys recursively', () => {
    const input = JSON.parse('{"a":{"$gt":1,"ok":2},"b.c":1,"__proto__":{"x":1},"list":[{"$where":"1"},3]}');
    expect(stripMongoOperators(input)).toEqual({ a: { ok: 2 }, list: [{}, 3] });
  });
});

describe('env', () => {
  it('fails fast on missing or weak secrets and insecure prod cookies', () => {
    expect(() => loadEnv({ MONGODB_URI: 'x', JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        MONGODB_URI: 'x',
        JWT_ACCESS_SECRET: 'a'.repeat(40),
        COOKIE_SECURE: 'false',
      }),
    ).toThrow(/COOKIE_SECURE/);
    const ok = loadEnv({
      MONGODB_URI: 'x',
      JWT_ACCESS_SECRET: 'a'.repeat(40),
      APP_ORIGIN: 'https://a.com/, https://b.com',
    });
    expect(ok.appOrigins).toEqual(['https://a.com', 'https://b.com']);
  });
});
