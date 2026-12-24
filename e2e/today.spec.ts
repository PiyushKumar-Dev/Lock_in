import { expect, test } from '@playwright/test';
import { apiUser, login, PASSWORD, uniqueName } from './helpers';

test('sign up, finish setup, plan a block, mark it done and see 100%', async ({ page, isMobile }) => {
  const username = uniqueName('e2e');
  await page.goto('/');
  await page.getByRole('link', { name: 'Create your free account' }).click();

  await page.getByLabel('Display name').fill('E2E Tester');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email').fill(`${username}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: /create account|sign up/i }).click();

  // First-run setup: say who you are, pick one thing to keep up with, skip the rest.
  await page.getByRole('button', { name: 'Student' }).click();
  await page.getByRole('button', { name: 'JEE', exact: true }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: /Physics/ }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  // The last step is choosing a lock; the yellow one is already on.
  await page.getByRole('button', { name: 'Start using Lock-in' }).click();
  await page.waitForURL('**/today');
  // The menu holds what they chose, and Health stays out because they didn't tick it.
  if (isMobile) await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('link', { name: 'Physics' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Health' })).toHaveCount(0);
  if (isMobile) await page.keyboard.press('Escape');

  await page.getByLabel('Add to the plan').fill('Reading 30');
  await page.getByLabel('Add to the plan').press('Enter');
  await page.getByRole('button', { name: 'Mark Reading done' }).click();
  await expect(page.getByText('1 of 1 done')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Today is locked' })).toBeVisible();

  // It was saved on the server, not just on screen.
  await page.reload();
  await expect(page.getByText('1 of 1 done')).toBeVisible();
});

test('lock in without a plan: press the lock, and it is on the plan', async ({ page, request }) => {
  const { email } = await apiUser(request, uniqueName('lock'));
  await login(page, email);
  await page.getByLabel('What are you locking in on?').fill('Guitar');
  await page.getByRole('button', { name: 'Lock in on Guitar, 25 minutes' }).click();
  await page.waitForURL('**/focus');
  await expect(page.getByRole('heading', { name: 'Guitar' })).toBeVisible();

  // The timer survives a reload, because a phone may close the tab in the middle.
  await page.reload();
  await expect(page.getByRole('timer', { name: /^2[45] minutes/ })).toBeVisible();
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('button', { name: 'Open Guitar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open the timer' }).first()).toBeVisible();
});
