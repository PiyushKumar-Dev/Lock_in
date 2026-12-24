import { expect, test } from '@playwright/test';
import { PASSWORD, uniqueName } from './helpers';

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
  await page.getByRole('button', { name: 'Start using Lock-in' }).click();
  await page.waitForURL('**/today');
  // The menu holds what they chose, and Health stays out because they didn't tick it.
  if (isMobile) await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('link', { name: 'Physics' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Health' })).toHaveCount(0);
  if (isMobile) await page.getByRole('button', { name: 'More' }).click();

  await page.getByRole('button', { name: 'Add first block' }).click();
  await page.getByLabel('Block title').first().fill('Read one chapter');
  await page.getByLabel('Status').first().selectOption('done');
  const summary = page.getByRole('region', { name: 'Day summary' });
  await expect(summary).toContainText('100%');

  // It was saved on the server, not just on screen.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Day summary' })).toContainText('100%');
});
