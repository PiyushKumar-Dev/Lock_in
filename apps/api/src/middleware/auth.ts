import type { RequestHandler } from 'express';
import { verifyAccessToken } from '../lib/jwt.js';
import { unauthorized } from '../lib/errors.js';
import { User } from '../models/User.js';

/**
 * A short memory of "tokens issued before this time are dead" per user, so most requests don't need a
 * database read. `null` = the account no longer exists. Entries live CACHE_MS; this server forgets an
 * entry at once when it changes it (see `forgetAuthUser`). Other servers catch up within CACHE_MS.
 */
const CACHE_MS = 30_000;
const cache = new Map<string, { validAfter: number | null; at: number }>();

export function forgetAuthUser(userId: string) {
  cache.delete(userId);
}

/** "Every access token issued before now is dead": after a password change or reset. Whole seconds,
 *  because a token's issue time (iat) is in whole seconds and the token issued right after must pass. */
export async function revokeAccessTokens(userId: string) {
  await User.updateOne(
    { _id: userId },
    { $set: { tokensValidAfter: new Date(Math.floor(Date.now() / 1000) * 1000) } },
  );
  forgetAuthUser(userId);
}

async function validAfter(userId: string): Promise<number | null> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.validAfter;
  const u = await User.findById(userId, { tokensValidAfter: 1 }).lean();
  const value = u ? (u.tokensValidAfter?.getTime() ?? 0) : null;
  if (cache.size > 10_000) cache.clear(); // keep memory bounded
  cache.set(userId, { validAfter: value, at: Date.now() });
  return value;
}

/** Lets the request through only with a valid access token of an account that still exists and whose
 *  tokens were not revoked after this one was issued. Sets req.user. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  const claims = token ? verifyAccessToken(token) : null;
  if (!claims) return next(unauthorized('Your session has expired. Please sign in again.'));
  try {
    const after = await validAfter(claims.userId);
    if (after === null || claims.issuedAt < after)
      return next(unauthorized('Your session has expired. Please sign in again.'));
  } catch (err) {
    return next(err);
  }
  req.user = { id: claims.userId };
  next();
};
