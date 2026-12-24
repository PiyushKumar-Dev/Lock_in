import { expect, test } from '@playwright/test';
import { PASSWORD, uniqueName } from './helpers';

test('sign up, finish setup, plan a block, mark it done and see 100%', async ({ page }) => {
  const username = uniqueName('e2e');
  await page.goto('/');
  await page.getByRole('link', { name: 'Create your free account' }).click();

  await page.getByLabel('Display name').fill('E2E Tester');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email').fill(`${username}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: /create account|sign up/i }).click();

  // First-run setup: accept the defaults on every step, start with a blank day.
  await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: /^(Next|Skip)$/ }).click();
  await page.getByRole('button', { name: 'Start using Lock-in' }).click();
  await page.waitForURL('**/today');

  await page.getByRole('button', { name: 'Add first block' }).click();
  await page.getByLabel('Block title').first().fill('Read one chapter');
  await page.getByLabel('Status').first().selectOption('done');
  const summary = page.getByRole('region', { name: 'Day summary' });
  await expect(summary).toContainText('100%');

  // It was saved on the server, not just on screen.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Day summary' })).toContainText('100%');
});
