import { rateLimit } from 'express-rate-limit';

/**
 * Counts requests per IP in a time window and answers 429 past the limit. Each call makes a separate
 * counter. Behind a proxy (Render, Vercel…) TRUST_PROXY must be set, or every user shares one IP.
 */
const limiter = (opts: { max: number; windowMin: number; message: string }) =>
  rateLimit({
    windowMs: opts.windowMin * 60_000,
    limit: opts.max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ code: 'RATE_LIMITED', message: opts.message });
    },
  });

/** Sign-in and other password / email routes: few tries allowed. */
export const authLimiter = (opts: { max: number; windowMin: number }) =>
  limiter({ ...opts, message: 'Too many attempts. Please wait a few minutes.' });

/** Everything under /api/v1: a generous ceiling no normal use comes near. */
export const apiLimiter = (opts: { max: number; windowMin: number }) =>
  limiter({ ...opts, message: 'Too many requests. Please slow down and try again in a minute.' });
