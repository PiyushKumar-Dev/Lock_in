import { expect, test } from '@playwright/test';
import { apiUser, login, uniqueName } from './helpers';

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
  await expect(page.getByRole('button', { name: 'Open The paper' })).toBeVisible();

  await page.getByRole('button', { name: 'Add category' }).click();
  await page.getByLabel('New category name').fill('Painting');
  await page.getByLabel('New category name').press('Enter');
  await page.waitForURL('**/c/*');
  await page.getByRole('button', { name: 'I did this' }).click();
  await expect(page.getByRole('region', { name: 'Time spent' })).toContainText('30m');

  // Deleting the format leaves the day it was used on alone.
  await page.goto('/settings/templates');
  await page.getByRole('button', { name: 'Delete Exam day' }).click();
  await page.goto('/today');
  await expect(page.getByRole('button', { name: 'Open The paper' })).toBeVisible();
});
