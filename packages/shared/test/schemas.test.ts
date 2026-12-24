import { describe, expect, it } from 'vitest';
import {
  hhmm,
  loginSchema,
  objectId,
  resetPasswordSchema,
  signupSchema,
  timezone,
  verifyEmailSchema,
  ymd,
} from '../src/index.js';

describe('common schemas', () => {
  it('validates HH:mm', () => {
    expect(hhmm.safeParse('06:30').success).toBe(true);
    expect(hhmm.safeParse('23:59').success).toBe(true);
    expect(hhmm.safeParse('24:00').success).toBe(false);
    expect(hhmm.safeParse('6:30').success).toBe(false);
  });
  it('validates real calendar dates', () => {
    expect(ymd.safeParse('2026-02-28').success).toBe(true);
    expect(ymd.safeParse('2026-02-30').success).toBe(false);
    expect(ymd.safeParse('2026-2-3').success).toBe(false);
  });
  it('validates object ids and time zones', () => {
    expect(objectId.safeParse('64b7f0c2a1b2c3d4e5f60718').success).toBe(true);
    expect(objectId.safeParse('nope').success).toBe(false);
    expect(timezone.safeParse('Asia/Kolkata').success).toBe(true);
    expect(timezone.safeParse('Mars/Olympus').success).toBe(false);
  });
});

describe('auth schemas', () => {
  const ok = {
    email: '  Test@Example.com ',
    password: 'longenough',
    username: 'Lock_In1',
    displayName: 'Tester',
    timezone: 'Europe/London',
  };
  it('normalises email and username', () => {
    const r = signupSchema.parse(ok);
    expect(r.email).toBe('test@example.com');
    expect(r.username).toBe('lock_in1');
  });
  it('rejects short passwords, bad usernames and unknown keys', () => {
    expect(signupSchema.safeParse({ ...ok, password: 'short' }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, username: 'ab' }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, username: 'bad-name' }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, isAdmin: true }).success).toBe(false);
  });
  it('login requires both fields', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });
  it('email codes: six digits, spaces ignored', () => {
    expect(verifyEmailSchema.parse({ email: 'a@b.co', code: ' 123 456 ' }).code).toBe('123456');
    expect(verifyEmailSchema.safeParse({ email: 'a@b.co', code: '12345' }).success).toBe(false);
    expect(verifyEmailSchema.safeParse({ email: 'a@b.co', code: '12a456' }).success).toBe(false);
    expect(
      resetPasswordSchema.safeParse({ email: 'a@b.co', code: '000111', password: 'long-enough-pw' }).success,
    ).toBe(true);
  });
});
