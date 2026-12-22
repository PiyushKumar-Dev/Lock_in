import type { AuthResponse, LoginInput, MeDto, SignupInput } from '@lockin/shared';
import { api } from './client';

export const authApi = {
  signup: (body: SignupInput) => api<AuthResponse>('/auth/signup', { method: 'POST', json: body }),
  login: (body: LoginInput) => api<AuthResponse>('/auth/login', { method: 'POST', json: body }),
  logout: () => api<void>('/auth/logout', { method: 'POST' }),
  me: () => api<{ user: MeDto }>('/auth/me'),
  verifyEmail: (token: string) =>
    api<{ user: MeDto }>('/auth/verify-email', { method: 'POST', json: { token } }),
  resendVerification: (email: string) =>
    api<{ message: string }>('/auth/resend-verification', { method: 'POST', json: { email } }),
  forgotPassword: (email: string) =>
    api<{ message: string }>('/auth/forgot-password', { method: 'POST', json: { email } }),
  resetPassword: (token: string, password: string) =>
    api<{ message: string }>('/auth/reset-password', { method: 'POST', json: { token, password } }),
  usernameAvailable: (u: string) =>
    api<{ available: boolean }>(`/auth/username-available?u=${encodeURIComponent(u)}`),
};
