import { Router, type CookieOptions, type Request, type Response } from 'express';
import {
  changePasswordInput,
  forgotPasswordSchema,
  loginSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  signupSchema,
  verifyEmailSchema,
  usernameAvailableQuery,
} from '@lockin/shared';
import { env } from '../../config/env.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, revokeAccessTokens } from '../../middleware/auth.js';
import * as auth from './service.js';
import { AppError } from '../../lib/errors.js';
import { sha256 } from '../../lib/crypto.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { User } from '../../models/User.js';
import { RefreshToken } from '../../models/RefreshToken.js';
import { toMeDto } from './dto.js';

export const REFRESH_COOKIE = 'lockin_rt';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

function cookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env().COOKIE_SECURE,
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
    maxAge: env().REFRESH_TOKEN_DAYS * 86_400_000,
  };
}

function sendSession(res: Response, session: auth.Session, status = 200) {
  res.cookie(REFRESH_COOKIE, session.refreshToken, cookieOptions());
  res.status(status).json({ accessToken: session.accessToken, user: toMeDto(session.user) });
}

function clearCookie(res: Response) {
  const { maxAge: _maxAge, ...opts } = cookieOptions();
  res.clearCookie(REFRESH_COOKIE, opts);
}

const ua = (req: Request) => req.get('user-agent');

export function authRouter() {
  const r = Router();

  r.post('/signup', validate({ body: signupSchema }), async (req, res) => {
    sendSession(res, await auth.signup(req.body, ua(req)), 201);
  });

  r.post('/login', validate({ body: loginSchema }), async (req, res) => {
    sendSession(res, await auth.login(req.body, ua(req)));
  });

  r.post('/refresh', async (req, res) => {
    try {
      sendSession(res, await auth.refresh(req.cookies?.[REFRESH_COOKIE], ua(req)));
    } catch (err) {
      clearCookie(res);
      throw err;
    }
  });

  r.post('/logout', async (req, res) => {
    await auth.logout(req.cookies?.[REFRESH_COOKIE]);
    clearCookie(res);
    res.status(204).end();
  });

  r.post('/verify-email', validate({ body: verifyEmailSchema }), async (req, res) => {
    const user = await auth.verifyEmail(req.body.email, req.body.code);
    res.json({ user: toMeDto(user) });
  });

  r.post('/resend-verification', validate({ body: resendVerificationSchema }), async (req, res) => {
    await auth.resendVerification(req.body.email);
    res.json({ message: 'If that account needs confirming, we emailed a new code.' });
  });

  r.post('/forgot-password', validate({ body: forgotPasswordSchema }), async (req, res) => {
    await auth.forgotPassword(req.body.email);
    res.json({ message: 'If an account exists for that email, a reset code is on its way.' });
  });

  r.post('/reset-password', validate({ body: resetPasswordSchema }), async (req, res) => {
    await auth.resetPassword(req.body.email, req.body.code, req.body.password);
    clearCookie(res);
    res.json({ message: 'Password changed. Please sign in.' });
  });

  /** Change password: needs the current one. Signs out every other device; this one stays signed in.
   *  Lives under /auth because the refresh cookie (path /api/v1/auth) tells us which device "this one" is. */
  r.post('/change-password', requireAuth, validate({ body: changePasswordInput }), async (req, res) => {
    const userId = req.user!.id;
    const u = await User.findById(userId).select('+passwordHash');
    if (!u?.passwordHash || !(await verifyPassword(req.body.current, u.passwordHash)))
      throw new AppError(400, 'VALIDATION_ERROR', 'Current password is incorrect', {
        current: 'Current password is incorrect',
      });
    u.passwordHash = await hashPassword(req.body.next);
    await u.save();
    const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    const mine = raw ? await RefreshToken.findOne({ tokenHash: sha256(raw) }, { family: 1 }).lean() : null;
    await RefreshToken.updateMany(
      { userId, revokedAt: null, ...(mine && { family: { $ne: mine.family } }) },
      { $set: { revokedAt: new Date() } },
    );
    // Access tokens already handed out die too. This device's next call gets a 401, quietly refreshes
    // with its still-valid cookie and carries on; other devices have no valid cookie left.
    await revokeAccessTokens(userId);
    res.status(204).end();
  });

  r.get('/me', requireAuth, async (req, res) => {
    res.json({ user: toMeDto(await auth.getUser(req.user!.id)) });
  });

  r.get('/username-available', validate({ query: usernameAvailableQuery }), async (req, res) => {
    const { u } = req.validated!.query as { u: string };
    res.json({ available: await auth.usernameAvailable(u) });
  });

  return r;
}
