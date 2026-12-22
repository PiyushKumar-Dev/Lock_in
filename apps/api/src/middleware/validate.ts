import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

export interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * The schemas each validate() middleware checks, so the API docs (openapi/document.ts) can be built from
 * the exact same rules the server enforces. A WeakMap keeps this off the function object itself.
 */
export const routeSchemas = new WeakMap<RequestHandler, Schemas>();

/** Validates the request with zod. On failure the error handler returns 400 with per-field messages. */
export const validate = (schemas: Schemas): RequestHandler => {
  const mw: RequestHandler = (req, _res, next) => {
    if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
    req.validated = {
      query: schemas.query ? schemas.query.parse(req.query) : undefined,
      params: schemas.params ? schemas.params.parse(req.params) : undefined,
    };
    next();
  };
  routeSchemas.set(mw, schemas);
  return mw;
};
