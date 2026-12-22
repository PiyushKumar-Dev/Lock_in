import { z, type ZodType } from 'zod';
import type { RequestHandler, Router } from 'express';
import { MOUNTS } from '../routes.js';
import { routeSchemas, type Schemas } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { ROUTE_DOCS } from './descriptions.js';

/*
 * The OpenAPI 3.1 document behind /api/docs, built from the running code:
 * 1. routes.ts lists every router and where it is mounted;
 * 2. each router's own route table gives the paths and methods;
 * 3. each route's validate() middleware gives the exact zod schemas for body, query and path parameters;
 * 4. requireAuth (on the router or the route) marks it as needing a Bearer token;
 * 5. descriptions.ts adds the summary, what success returns and the extra error codes.
 */

export interface RouteInfo {
  method: string;
  /** OpenAPI form, e.g. /days/{date}/blocks/{id} */
  path: string;
  tag: string;
  auth: boolean;
  schemas: Schemas;
}

interface Layer {
  route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: RequestHandler }> };
  handle: RequestHandler;
}

const toOpenApiPath = (p: string) => p.replace(/:(\w+)/g, '{$1}');
const join = (prefix: string, path: string) =>
  `${prefix === '/' ? '' : prefix}${path === '/' ? '' : path}` || '/';
const tagOf = (prefix: string) => {
  const t = prefix.replace(/^\//, '');
  if (!t) return 'Your data';
  return t.charAt(0).toUpperCase() + t.slice(1).replace(/-/g, ' ');
};

/** Every route the API serves, read from the routers themselves. */
export function listRoutes(): RouteInfo[] {
  const out: RouteInfo[] = [];
  for (const [prefix, make] of MOUNTS) {
    const router = make() as Router & { stack: Layer[] };
    let routerAuth = false;
    for (const layer of router.stack) {
      if (!layer.route) {
        if (layer.handle === requireAuth) routerAuth = true;
        continue;
      }
      const handles = layer.route.stack.map((s) => s.handle);
      const schemas = handles.map((h) => routeSchemas.get(h)).find(Boolean) ?? {};
      for (const method of Object.keys(layer.route.methods)) {
        out.push({
          method: method.toUpperCase(),
          path: toOpenApiPath(join(prefix, layer.route.path)),
          tag: tagOf(prefix),
          auth: routerAuth || handles.includes(requireAuth),
          schemas,
        });
      }
    }
  }
  return out;
}

const jsonSchema = (s: ZodType) =>
  z.toJSONSchema(s, { io: 'input', unrepresentable: 'any' }) as {
    properties?: Record<string, object>;
    required?: string[];
  };

function parameters(r: RouteInfo) {
  const params: object[] = [];
  const pathProps = r.schemas.params ? (jsonSchema(r.schemas.params).properties ?? {}) : {};
  for (const name of [...r.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!)) {
    params.push({ name, in: 'path', required: true, schema: pathProps[name] ?? { type: 'string' } });
  }
  if (r.schemas.query) {
    const q = jsonSchema(r.schemas.query);
    for (const [name, schema] of Object.entries(q.properties ?? {})) {
      params.push({ name, in: 'query', required: q.required?.includes(name) ?? false, schema });
    }
  }
  return params;
}

const ERROR_TEXT: Record<number, string> = {
  400: 'Invalid input (fields says which)',
  401: 'Not signed in, or the access token expired',
  403: 'Not allowed (e.g. not the group owner)',
  404: 'Not found (also used when you may not see it)',
  409: 'Conflict (already exists, full, or already running)',
  413: 'Body too large',
  423: 'Account locked after too many wrong passwords',
  429: 'Too many requests',
  503: 'Database not reachable',
};

/** OpenAPI 3.1 document. Request schemas are generated from the same zod schemas the API validates with. */
export function openApiDocument() {
  const paths: Record<string, Record<string, object>> = {};
  for (const r of listRoutes()) {
    const doc = ROUTE_DOCS[`${r.method} ${r.path}`];
    const code = doc?.code ?? 200;
    const errorCodes = [
      ...new Set([
        ...(r.schemas.body || r.schemas.query || r.schemas.params ? [400] : []),
        ...(r.auth ? [401] : []),
        ...(doc?.e ?? []),
      ]),
    ];
    const responses: Record<string, object> = {
      [code]: code === 204 ? { description: 'Done (no body)' } : { description: doc?.r ?? 'OK' },
    };
    for (const c of errorCodes.sort())
      responses[c] = {
        description: ERROR_TEXT[c] ?? 'Error',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
      };
    (paths[r.path] ??= {})[r.method.toLowerCase()] = {
      tags: [r.tag],
      summary: doc?.s ?? `${r.method} ${r.path}`,
      ...(doc?.d && { description: doc.d }),
      ...(r.auth && { security: [{ bearer: [] }] }),
      parameters: parameters(r),
      ...(r.schemas.body && {
        requestBody: {
          required: true,
          content: { 'application/json': { schema: jsonSchema(r.schemas.body) } },
        },
      }),
      responses,
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'Lock-in API',
      version: '1.0.0',
      description: [
        'All endpoints live under /api/v1 and speak JSON. Errors are always `{ code, message, fields? }`.',
        '',
        '**Signing in:** POST /auth/login (or /auth/signup) returns an `accessToken` (valid 15 minutes) and sets an',
        'httpOnly refresh cookie. Send the token as `Authorization: Bearer <token>`. When it expires, POST /auth/refresh',
        'gives a new one. Use the Authorize button above to try signed-in endpoints here.',
        '',
        'Dates are `YYYY-MM-DD` in your own time zone; times are `HH:MM`. Request rules shown here are generated from the',
        'exact zod schemas the server validates with.',
      ].join('\n'),
    },
    servers: [{ url: '/api/v1' }],
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: {
        Error: {
          type: 'object',
          required: ['code', 'message'],
          properties: {
            code: { type: 'string' },
            message: { type: 'string' },
            fields: { type: 'object', additionalProperties: { type: 'string' } },
          },
        },
      },
    },
    paths,
  };
}
