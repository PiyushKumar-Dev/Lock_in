import { Router } from 'express';
import { dbState } from '../../db/connect.js';

const startedAt = Date.now();
const version = process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? process.env.npm_package_version ?? 'dev';

export function healthRouter() {
  const r = Router();
  r.get('/', (_req, res) => {
    const db = dbState();
    res.status(db === 'up' ? 200 : 503).json({
      ok: db === 'up',
      db,
      version,
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    });
  });
  return r;
}
