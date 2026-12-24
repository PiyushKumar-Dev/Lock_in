import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  LOCK_MINUTES,
  MAX_CODE_TRIES,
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

/** How long a token that was just rotated may be used again (see `refresh`). */
const ROTATION_GRACE_MS = 60_000;

/**
 * Rotates the refresh token. Presenting an already-rotated token revokes the whole family (likely theft),
 * with one exception: someone who closes or reloads the page before the answer arrives still holds the old
 * token. So for a minute it may be used again, as long as its replacement is untouched: not used, and not
 * ended by a sign-out or a password change.
 */
export async function refresh(rawToken: string | undefined, userAgent?: string): Promise<Session> {
  if (!rawToken) throw invalidSession();
  const now = new Date();
  const tokenHash = sha256(rawToken);
  const current = await RefreshToken.findOne({ tokenHash });
  if (!current) throw invalidSession();
  if (current.expiresAt <= now) throw invalidSession();
  const user = await User.findById(current.userId);
  if (!user) throw invalidSession();

  // The replacement is stored first, so whoever finds the old token rotated can also find what replaced it.
  const next = await issueRefreshToken(user.id, current.family, userAgent);
  // Atomic claim: only one request rotates the token.
  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: current._id, revokedAt: null },
    { $set: { revokedAt: now, replacedBy: sha256(next) } },
    { returnDocument: 'after' },
  );
  if (!claimed && !(await inGrace(tokenHash, now))) {
    await RefreshToken.updateMany({ family: current.family, revokedAt: null }, { $set: { revokedAt: now } });
    throw invalidSession();
  }
  return { accessToken: signAccessToken(user.id), refreshToken: next, user };
}

/** Whether a rotated token is still in its minute of grace. */
async function inGrace(tokenHash: string, now: Date): Promise<boolean> {
  const old = await RefreshToken.findOne({ tokenHash }).lean();
  if (!old?.revokedAt || !old.replacedBy) return false; // ended by a sign-out, not rotated
  if (now.getTime() - old.revokedAt.getTime() > ROTATION_GRACE_MS) return false;
  return (await RefreshToken.exists({ tokenHash: old.replacedBy, revokedAt: null })) !== null;
}

export async function logout(rawToken: string | undefined) {
  if (!rawToken) return;
  const current = await RefreshToken.findOne({ tokenHash: sha256(rawToken) }).lean();
  if (!current) return;
  // The whole family, so a replacement the browser never received can't keep this sign-in alive.
  await RefreshToken.updateMany(
    { family: current.family, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

// ---------- one-time tokens ----------

/** Time between two emailed codes of the same kind for one account (stops mail-bombing an inbox). */
export const LINK_COOLDOWN_MS = 60_000;

/**
 * Emails carry a 6-digit code, not a link with a secret in it: mail providers rewrite links through their
 * click trackers (which some networks and ad blockers block, and which would see the secret). Only an HMAC
 * of the code is stored, keyed with the server secret and bound to the user and the kind of code.
 */
const codeHash = (userId: string, type: 'verify' | 'reset', code: string) =>
  createHmac('sha256', env().JWT_ACCESS_SECRET).update(`${userId}:${type}:${code}`).digest('hex');

/** null = a code of this kind was sent less than LINK_COOLDOWN_MS ago, so don't send another yet. */
async function createAuthCode(userId: string, type: 'verify' | 'reset', ttlMs: number) {
  const recent = await AuthToken.exists({
    userId,
    type,
    createdAt: { $gt: new Date(Date.now() - LINK_COOLDOWN_MS) },
  });
  if (recent) return null;
  // Only the newest code of each kind works.
  await AuthToken.updateMany({ userId, type, usedAt: null }, { $set: { usedAt: new Date() } });
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await AuthToken.create({
    userId,
    type,
    tokenHash: codeHash(userId, type, code),
    expiresAt: new Date(Date.now() + ttlMs),
  });
  return code;
}

const invalidCode = () =>
  new AppError(
    400,
    'INVALID_TOKEN',
    'That code is wrong or has expired. Check the newest email, or ask for a new code.',
    {
      code: 'Wrong or expired code',
    },
  );

/**
 * Checks an emailed code and uses it up. Each code allows MAX_CODE_TRIES guesses: the try is counted
 * atomically *before* comparing, so parallel guesses can't exceed it. Together with the per-IP rate
 * limit and one new code per minute, guessing 1 of 1,000,000 is hopeless.
 */
async function consumeAuthCode(email: string, code: string, type: 'verify' | 'reset') {
  const user = await User.findOne({ email }, { _id: 1 }).lean();
  if (!user) throw invalidCode();
  const now = new Date();
  const live = { userId: user._id, type, usedAt: null, expiresAt: { $gt: now } };
  const token = await AuthToken.findOneAndUpdate(
    { ...live, attempts: { $lt: MAX_CODE_TRIES } },
    { $inc: { attempts: 1 } },
    { sort: { createdAt: -1 }, returnDocument: 'after' },
  );
  if (!token) throw invalidCode();
  const want = Buffer.from(token.tokenHash);
  const given = Buffer.from(codeHash(String(user._id), type, code));
  if (want.length !== given.length || !timingSafeEqual(want, given)) {
    if (token.attempts >= MAX_CODE_TRIES)
      await AuthToken.updateOne({ _id: token._id }, { $set: { usedAt: now } });
    throw invalidCode();
  }
  const claimed = await AuthToken.findOneAndUpdate(
    { _id: token._id, usedAt: null },
    { $set: { usedAt: now } },
  );
  if (!claimed) throw invalidCode();
  return claimed;
}

/** The page where the code is typed in (shown as plain text in the email, never as a tracked link). */
const page = (path: string) => `${env().appOrigins[0]}${path}`;

async function sendVerification(user: UserDoc) {
  const code = await createAuthCode(user.id, 'verify', VERIFY_TOKEN_HOURS * 3_600_000);
  if (code) await sendMail(verifyEmailMail(user.email, user.displayName, code, page('/verify-email')));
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

export async function verifyEmail(email: string, code: string) {
  const token = await consumeAuthCode(email, code, 'verify');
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
    const code = await createAuthCode(user.id, 'reset', RESET_TOKEN_MINUTES * 60_000);
    if (code) await sendMail(resetPasswordMail(user.email, user.displayName, code, page('/reset-password')));
  });
}

export async function resetPassword(email: string, code: string, password: string) {
  const token = await consumeAuthCode(email, code, 'reset');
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
