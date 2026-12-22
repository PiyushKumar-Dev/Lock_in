import { randomUUID } from 'node:crypto';
import {
  LOCK_MINUTES,
  MAX_FAILED_LOGINS,
  RESET_TOKEN_MINUTES,
  VERIFY_TOKEN_HOURS,
  type LoginInput,
  type SignupInput,
} from '@lockin/shared';
import { env } from '../../config/env.js';
import { AppError, conflict } from '../../lib/errors.js';
import { randomToken, sha256 } from '../../lib/crypto.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../../lib/password.js';
import { signAccessToken } from '../../lib/jwt.js';
import { resetPasswordMail, sendMail, verifyEmailMail } from '../../lib/mailer.js';
import { User, type UserDoc } from '../../models/User.js';
import { RefreshToken } from '../../models/RefreshToken.js';
import { AuthToken } from '../../models/AuthToken.js';
import { logger } from '../../lib/logger.js';
import { revokeAccessTokens } from '../../middleware/auth.js';

const invalidToken = () =>
  new AppError(400, 'INVALID_TOKEN', 'This link is invalid or has expired. Request a new one.');
const invalidSession = () =>
  new AppError(401, 'UNAUTHORIZED', 'Your session has ended. Please sign in again.');

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: UserDoc;
}

// ---------- refresh tokens ----------

async function issueRefreshToken(userId: string, family: string, userAgent?: string) {
  const raw = randomToken();
  await RefreshToken.create({
    userId,
    tokenHash: sha256(raw),
    family,
    userAgent: userAgent?.slice(0, 300) ?? null,
    expiresAt: new Date(Date.now() + env().REFRESH_TOKEN_DAYS * 86_400_000),
  });
  return raw;
}

async function startSession(user: UserDoc, userAgent?: string): Promise<Session> {
  const refreshToken = await issueRefreshToken(user.id, randomUUID(), userAgent);
  return { accessToken: signAccessToken(user.id), refreshToken, user };
}

/** Rotates the refresh token. Presenting an already-rotated token revokes the whole family (likely theft). */
export async function refresh(rawToken: string | undefined, userAgent?: string): Promise<Session> {
  if (!rawToken) throw invalidSession();
  const now = new Date();
  const current = await RefreshToken.findOne({ tokenHash: sha256(rawToken) });
  if (!current) throw invalidSession();
  if (current.revokedAt) {
    await RefreshToken.updateMany({ family: current.family, revokedAt: null }, { $set: { revokedAt: now } });
    throw invalidSession();
  }
  if (current.expiresAt <= now) throw invalidSession();

  // Atomic claim so two parallel refreshes can't both succeed with the same token.
  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: current._id, revokedAt: null },
    { $set: { revokedAt: now } },
    { returnDocument: 'after' },
  );
  if (!claimed) throw invalidSession();

  const user = await User.findById(current.userId);
  if (!user) throw invalidSession();

  const next = await issueRefreshToken(user.id, current.family, userAgent);
  await RefreshToken.updateOne({ _id: current._id }, { $set: { replacedBy: sha256(next) } });
  return { accessToken: signAccessToken(user.id), refreshToken: next, user };
}

export async function logout(rawToken: string | undefined) {
  if (!rawToken) return;
  await RefreshToken.updateOne(
    { tokenHash: sha256(rawToken), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

// ---------- one-time tokens ----------

/** Seconds between two emailed links of the same kind for one account (stops mail-bombing an inbox). */
export const LINK_COOLDOWN_MS = 60_000;

/** null = a link of this kind was sent less than LINK_COOLDOWN_MS ago, so don't send another yet. */
async function createAuthToken(userId: string, type: 'verify' | 'reset', ttlMs: number) {
  const recent = await AuthToken.exists({
    userId,
    type,
    createdAt: { $gt: new Date(Date.now() - LINK_COOLDOWN_MS) },
  });
  if (recent) return null;
  // Only the newest link of each kind works.
  await AuthToken.updateMany({ userId, type, usedAt: null }, { $set: { usedAt: new Date() } });
  const raw = randomToken();
  await AuthToken.create({ userId, type, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + ttlMs) });
  return raw;
}

async function consumeAuthToken(raw: string, type: 'verify' | 'reset') {
  const now = new Date();
  const token = await AuthToken.findOneAndUpdate(
    { tokenHash: sha256(raw), type, usedAt: null, expiresAt: { $gt: now } },
    { $set: { usedAt: now } },
    { returnDocument: 'after' },
  );
  if (!token) throw invalidToken();
  return token;
}

const link = (path: string, token: string) =>
  `${env().appOrigins[0]}${path}?token=${encodeURIComponent(token)}`;

async function sendVerification(user: UserDoc) {
  const raw = await createAuthToken(user.id, 'verify', VERIFY_TOKEN_HOURS * 3_600_000);
  if (raw) await sendMail(verifyEmailMail(user.email, user.displayName, link('/verify-email', raw)));
}

/**
 * Runs work after the response is sent, so how long the request takes doesn't reveal whether an account
 * exists (sending mail is slow). Errors are logged, never shown. In tests the caller waits for it, so tests
 * can read the outbox right after the response.
 */
function afterResponse(work: () => Promise<void>): Promise<void> | undefined {
  const p = work().catch((err: unknown) => logger.error({ err }, 'background auth email failed'));
  return env().NODE_ENV === 'test' ? p : undefined;
}

// ---------- flows ----------

export async function signup(input: SignupInput, userAgent?: string): Promise<Session> {
  const [emailTaken, usernameTaken] = await Promise.all([
    User.exists({ email: input.email }),
    User.exists({ username: input.username }),
  ]);
  if (emailTaken || usernameTaken) {
    const fields: Record<string, string> = {};
    if (emailTaken) fields.email = 'An account with this email already exists';
    if (usernameTaken) fields.username = 'This username is taken';
    throw conflict('Some details are already in use', fields);
  }
  const user = await User.create({
    email: input.email,
    username: input.username,
    displayName: input.displayName,
    timezone: input.timezone,
    passwordHash: await hashPassword(input.password),
  });
  // Sent after the answer, so a slow or broken mail provider never holds up (or fails) sign-up.
  await afterResponse(() => sendVerification(user));
  return startSession(user, userAgent);
}

export async function login(input: LoginInput, userAgent?: string): Promise<Session> {
  const user = await User.findOne({ email: input.email }).select('+passwordHash +failedLogins +lockedUntil');
  if (!user || !user.passwordHash) {
    await burnPasswordCheck(input.password);
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }
  const now = Date.now();
  if (user.lockedUntil && user.lockedUntil.getTime() > now) {
    const mins = Math.ceil((user.lockedUntil.getTime() - now) / 60_000);
    throw new AppError(
      423,
      'ACCOUNT_LOCKED',
      `Too many failed attempts. Try again in ${mins} min, or reset your password.`,
    );
  }
  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) {
    // Atomic count, so parallel wrong guesses can't slip past the limit.
    const after = await User.findOneAndUpdate(
      { _id: user._id },
      { $inc: { failedLogins: 1 } },
      { returnDocument: 'after', projection: { failedLogins: 1 } },
    ).lean();
    if ((after?.failedLogins ?? 0) >= MAX_FAILED_LOGINS) {
      await User.updateOne(
        { _id: user._id },
        { $set: { failedLogins: 0, lockedUntil: new Date(now + LOCK_MINUTES * 60_000) } },
      );
      throw new AppError(
        423,
        'ACCOUNT_LOCKED',
        `Too many failed attempts. Try again in ${LOCK_MINUTES} min, or reset your password.`,
      );
    }
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }
  if (user.failedLogins || user.lockedUntil) {
    await User.updateOne({ _id: user._id }, { $set: { failedLogins: 0, lockedUntil: null } });
  }
  return startSession(user, userAgent);
}

export async function verifyEmail(raw: string) {
  const token = await consumeAuthToken(raw, 'verify');
  const user = await User.findByIdAndUpdate(
    token.userId,
    { $set: { emailVerified: true } },
    { returnDocument: 'after' },
  );
  if (!user) throw invalidToken();
  return user;
}

export async function resendVerification(email: string) {
  await afterResponse(async () => {
    const user = await User.findOne({ email });
    if (user && !user.emailVerified) await sendVerification(user);
  });
}

export async function forgotPassword(email: string) {
  // Same answer, same timing either way: don't reveal which emails have accounts.
  await afterResponse(async () => {
    const user = await User.findOne({ email });
    if (!user) return;
    const raw = await createAuthToken(user.id, 'reset', RESET_TOKEN_MINUTES * 60_000);
    if (raw) await sendMail(resetPasswordMail(user.email, user.displayName, link('/reset-password', raw)));
  });
}

export async function resetPassword(raw: string, password: string) {
  const token = await consumeAuthToken(raw, 'reset');
  const passwordHash = await hashPassword(password);
  // Clicking the emailed link also proves the user owns the address.
  await User.updateOne(
    { _id: token.userId },
    { $set: { passwordHash, failedLogins: 0, lockedUntil: null, emailVerified: true } },
  );
  // Sign out every device, and kill access tokens already handed out.
  await revokeAccessTokens(String(token.userId));
  await RefreshToken.updateMany(
    { userId: token.userId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

export async function getUser(id: string) {
  const user = await User.findById(id);
  if (!user) throw invalidSession();
  return user;
}

export async function usernameAvailable(username: string) {
  return !(await User.exists({ username }));
}
