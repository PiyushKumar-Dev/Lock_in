import { z } from 'zod';
import { DISPLAY_NAME_MAX, PASSWORD_MAX, PASSWORD_MIN, USERNAME_RE } from '../constants.js';
import { timezone } from './common.js';

export const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email').max(254));
export const password = z
  .string()
  .min(PASSWORD_MIN, `At least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX, `At most ${PASSWORD_MAX} characters`);
export const username = z.string().trim().toLowerCase().regex(USERNAME_RE, '3–20 characters: a–z, 0–9 and _');
export const displayName = z.string().trim().min(1, 'Required').max(DISPLAY_NAME_MAX);

export const signupSchema = z.strictObject({
  email,
  password,
  username,
  displayName,
  timezone,
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1, 'Required').max(PASSWORD_MAX),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** The 6-digit code from a verify / reset email. Spaces are ignored ("123 456" works). */
export const emailCode = z
  .string()
  .transform((s) => s.replace(/\s+/g, ''))
  .pipe(z.string().regex(/^\d{6}$/, 'Enter the 6-digit code from the email'));

export const verifyEmailSchema = z.strictObject({ email, code: emailCode });
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const forgotPasswordSchema = z.strictObject({ email });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.strictObject({ email, code: emailCode, password });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const resendVerificationSchema = z.strictObject({ email });

export const usernameAvailableQuery = z.strictObject({ u: username });
