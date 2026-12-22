import type { RequestHandler } from 'express';

/**
 * Removes keys that start with "$" or contain "." from req.body and req.params, recursively.
 * Blocks NoSQL operator injection such as {"email": {"$gt": ""}}.
 * (express-mongo-sanitize doesn't work on Express 5, where req.query is read-only;
 * query strings are parsed into plain strings by validate() instead.)
 */
export function stripMongoOperators<T>(value: T, depth = 0): T {
  if (depth > 20) return value;
  if (Array.isArray(value)) return value.map((v) => stripMongoOperators(v, depth + 1)) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (
        k.startsWith('$') ||
        k.includes('.') ||
        k === '__proto__' ||
        k === 'constructor' ||
        k === 'prototype'
      )
        continue;
      out[k] = stripMongoOperators(v, depth + 1);
    }
    return out as T;
  }
  return value;
}

export const sanitize: RequestHandler = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') req.body = stripMongoOperators(req.body);
  if (req.params) {
    for (const k of Object.keys(req.params)) if (k.startsWith('$')) delete req.params[k];
  }
  next();
};
