import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const PASSWORD = 'e2e-password-123';
/** A unique username for this run (lowercase letters and digits, max 20). */
export const uniqueName = (prefix: string) =>
  `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e3)}`.slice(0, 20);

/** Create an account straight through the API (faster than the form) and finish first-run setup. */
export async function apiUser(request: APIRequestContext, username: string) {
  const res = await request.post('/api/v1/auth/signup', {
    data: {
      displayName: `E2E ${username}`,
      username,
      email: `${username}@example.com`,
      password: PASSWORD,
      timezone: 'Asia/Kolkata',
    },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const { accessToken } = (await res.json()) as { accessToken: string };
  const done = await request.post('/api/v1/me/onboarding', {
    data: { starter: null },
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(done.ok(), await done.text()).toBeTruthy();
  return { username, email: `${username}@example.com` };
}

export async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/today');
}
