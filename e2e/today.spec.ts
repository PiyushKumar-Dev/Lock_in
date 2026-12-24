import { expect, test } from '@playwright/test';
import { apiUser, login, PASSWORD, uniqueName } from './helpers';

test('sign up, finish setup, plan a block, mark it done and see 100%', async ({ page }) => {
  const username = uniqueName('e2e');
  await page.goto('/');
  await page.getByRole('link', { name: 'Create your free account' }).click();

  await page.getByLabel('Display name').fill('E2E Tester');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email').fill(`${username}@example.com`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account|sign up/i }).click();

  // First-run setup: say who you are, pick one thing to keep up with, skip the rest.
  await page.getByRole('button', { name: 'Student' }).click();
  await page.getByRole('button', { name: 'JEE', exact: true }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: /Physics/ }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Start using Lock-in' }).click();
  await page.waitForURL('**/today');
  await expect(page.getByRole('link', { name: 'Physics' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Health' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Add first block' }).click();
  await page.getByLabel('Block title').first().fill('Read one chapter');
  await page.getByLabel('Status').first().selectOption('done');
  const summary = page.getByRole('region', { name: 'Day summary' });
  await expect(summary).toContainText('100%');

  // It was saved on the server, not just on screen.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Day summary' })).toContainText('100%');
});

test('make a day format, use it, add a category and log time in it', async ({ page, request }) => {
  const { email } = await apiUser(request, uniqueName('fmt'));
  await login(page, email);

  await page.goto('/settings/templates');
  await page.getByLabel('New day format').fill('Exam day');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByLabel('Block title').fill('The paper');
  await page.getByRole('button', { name: 'Save day format' }).click();
  await page.getByRole('button', { name: 'Use Exam day today' }).click();
  await page.waitForURL('**/today');
  await expect(page.getByLabel('Block title')).toHaveValue('The paper');

  await page.getByRole('button', { name: 'Add category' }).click();
  await page.getByLabel('New category name').fill('Painting');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.waitForURL('**/c/*');
  await page.getByRole('button', { name: 'I did this' }).click();
  await expect(page.getByRole('region', { name: 'Time spent' })).toContainText('30m');

  // Deleting the format leaves the day it was used on alone.
  await page.goto('/settings/templates');
  await page.getByRole('button', { name: 'Delete Exam day' }).click();
  await page.goto('/today');
  await expect(page.getByLabel('Block title').first()).toHaveValue('The paper');
});
