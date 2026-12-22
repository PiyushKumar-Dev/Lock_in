import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from './helpers.js';
import { listRoutes, openApiDocument } from '../src/openapi/document.js';
import { ROUTE_DOCS } from '../src/openapi/descriptions.js';

describe('API docs', () => {
  const routes = listRoutes();
  const keys = routes.map((r) => `${r.method} ${r.path}`);

  it('describes every route, and nothing that does not exist', () => {
    expect(keys.filter((k) => !ROUTE_DOCS[k])).toEqual([]);
    expect(Object.keys(ROUTE_DOCS).filter((k) => !keys.includes(k))).toEqual([]);
  });

  it('marks every route except the public ones as needing sign-in', () => {
    const open = routes.filter((r) => !r.auth).map((r) => `${r.method} ${r.path}`);
    expect(open.sort()).toEqual(
      [
        'GET /health',
        'POST /auth/signup',
        'POST /auth/login',
        'POST /auth/refresh',
        'POST /auth/logout',
        'POST /auth/verify-email',
        'POST /auth/resend-verification',
        'POST /auth/forgot-password',
        'POST /auth/reset-password',
        'GET /auth/username-available',
        'POST /internal/cron/tick',
      ].sort(),
    );
  });

  it('builds request bodies and parameters from the zod schemas', () => {
    const doc = openApiDocument() as unknown as {
      paths: Record<
        string,
        Record<
          string,
          {
            requestBody?: { content: Record<string, { schema: { properties: object } }> };
            parameters: Array<{ name: string; in: string }>;
          }
        >
      >;
    };
    const signup = doc.paths['/auth/signup']!.post!;
    expect(Object.keys(signup.requestBody!.content['application/json']!.schema.properties)).toEqual(
      expect.arrayContaining(['email', 'password', 'username']),
    );
    const board = doc.paths['/leaderboards']!.get!;
    expect(board.parameters.map((p) => p.name)).toEqual(
      expect.arrayContaining(['scope', 'period', 'groupId']),
    );
    const block = doc.paths['/days/{date}/blocks/{id}']!.patch!;
    expect(block.parameters.filter((p) => p.in === 'path').map((p) => p.name)).toEqual(['date', 'id']);
  });

  it('serves the document', async () => {
    const res = await request(app()).get('/api/openapi.json').expect(200);
    const operations = Object.values(res.body.paths as Record<string, object>).flatMap((p) => Object.keys(p));
    expect(operations).toHaveLength(routes.length);
    expect(routes.length).toBeGreaterThanOrEqual(120);
  });
});
