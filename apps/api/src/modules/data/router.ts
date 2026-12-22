import { Router } from 'express';
import { deleteAccountInput, legacyImportInput } from '@lockin/shared';
import { forgetAuthUser, requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AppError, notFound } from '../../lib/errors.js';
import { uid } from '../../lib/http.js';
import { verifyPassword } from '../../lib/password.js';
import { User, userDataModels } from '../../models/registry.js';
import { RefreshToken } from '../../models/RefreshToken.js';
import { AuthToken } from '../../models/AuthToken.js';
import { toMeDto } from '../auth/dto.js';
import { exportSocial, removeSocial } from '../social/cleanup.js';
import { REFRESH_COOKIE, REFRESH_COOKIE_PATH } from '../auth/router.js';
import { importLegacy } from './legacyImport.js';

/** Strips database internals from an exported row. */
function clean(row: Record<string, unknown>) {
  const { _id, userId: _u, __v: _v, ...rest } = row;
  return { id: String(_id), ...rest };
}

/** /export, /import, /account: your data, your way out. */
export function dataRouter() {
  // requireAuth per route (not r.use): this router is mounted at the root of /api/v1.
  const r = Router();

  /** Everything you've put into Lock-in as one JSON file (no password hash, no sign-in tokens). */
  r.get('/export', requireAuth, async (req, res) => {
    const userId = uid(req);
    const u = await User.findById(userId);
    if (!u) throw notFound('Account not found');
    const out: Record<string, unknown> = {
      app: 'lock-in',
      version: 1,
      exportedAt: new Date().toISOString(),
      account: toMeDto(u),
    };
    for (const [name, M] of userDataModels) {
      const rows = await M.find({ userId }).lean();
      out[name] = rows.map((x) => clean(x as Record<string, unknown>));
    }
    Object.assign(out, await exportSocial(userId));
    const day = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Disposition', `attachment; filename="lock-in-export-${day}.json"`);
    res.json(out);
  });

  /** Old tracker backup. Use dryRun first to preview what would be added. */
  r.post('/import/legacy', requireAuth, validate({ body: legacyImportInput }), async (req, res) => {
    const { data, mode, dryRun } = req.body;
    res.json(await importLegacy(uid(req), data, { mode, dryRun }));
  });

  /**
   * Deletes the account and every row that belongs to it. Needs { confirm: "DELETE <username>" },
   * plus the password when the account has one.
   */
  r.delete('/account', requireAuth, validate({ body: deleteAccountInput }), async (req, res) => {
    const userId = uid(req);
    const u = await User.findById(userId).select('+passwordHash');
    if (!u) throw notFound('Account not found');
    if (req.body.confirm !== `DELETE ${u.username}`)
      throw new AppError(400, 'VALIDATION_ERROR', `Type DELETE ${u.username} to confirm`, {
        confirm: `Type DELETE ${u.username} exactly`,
      });
    if (u.passwordHash && !(req.body.password && (await verifyPassword(req.body.password, u.passwordHash))))
      throw new AppError(400, 'VALIDATION_ERROR', 'Password is incorrect', {
        password: 'Password is incorrect',
      });

    await Promise.all([
      ...userDataModels.map(([, M]) => M.deleteMany({ userId })),
      RefreshToken.deleteMany({ userId }),
      AuthToken.deleteMany({ userId }),
      removeSocial(userId),
    ]);
    await User.deleteOne({ _id: userId });
    forgetAuthUser(userId); // its access tokens stop working at once
    res.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH, httpOnly: true, sameSite: 'lax' });
    res.status(204).end();
  });

  return r;
}
