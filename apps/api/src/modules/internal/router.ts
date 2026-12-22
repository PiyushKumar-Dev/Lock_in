import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { env } from '../../config/env.js';
import { notFound, unauthorized } from '../../lib/errors.js';
import { runTick } from '../../jobs/tick.js';

let running = false;

/**
 * POST /internal/cron/tick: runs the hourly job on request, for an outside scheduler (used when the
 * server sleeps between visits and its own timer can't fire). Needs the `x-cron-secret` header.
 * Without CRON_SECRET set, this route doesn't exist (404).
 */
export function internalRouter() {
  const r = Router();
  r.post('/cron/tick', async (req, res) => {
    const secret = env().CRON_SECRET;
    if (!secret) throw notFound();
    const given = Buffer.from(String(req.get('x-cron-secret') ?? ''));
    const want = Buffer.from(secret);
    if (given.length !== want.length || !timingSafeEqual(given, want)) throw unauthorized('Bad cron secret');
    if (running) return res.status(202).json({ skipped: 'already running' });
    running = true;
    try {
      res.json(await runTick());
    } finally {
      running = false;
    }
  });
  return r;
}
