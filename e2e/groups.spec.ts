import { expect, test } from '@playwright/test';
import { apiUser, login, uniqueName } from './helpers';

test('create a group and join it with the invite link', async ({ browser, request }) => {
  const owner = await apiUser(request, uniqueName('e2eo'));
  const member = await apiUser(request, uniqueName('e2em'));

  const ctxO = await browser.newContext();
  const pageO = await ctxO.newPage();
  await login(pageO, owner.email);
  await pageO.goto('/groups');
  await pageO.getByLabel('Name').fill('E2E study group');
  await pageO.getByRole('button', { name: 'Create group' }).click();
  await pageO.waitForURL(/\/groups\/[a-f0-9]{24}$/);
  const codeBox = pageO.getByLabel('Invite code');
  await expect(codeBox).toHaveText(/^[A-Z2-9]{6}$/);
  const code = (await codeBox.textContent())!.trim();

  const ctxM = await browser.newContext();
  const pageM = await ctxM.newPage();
  await login(pageM, member.email);
  await pageM.goto(`/join/${code}`);
  await expect(pageM.getByRole('heading', { name: 'E2E study group' })).toBeVisible();
  await pageM.getByRole('button', { name: 'Join group' }).click();
  await expect(pageM.getByText('2 members of 50')).toBeVisible();

  // The owner sees the new member, and the join in the group's activity.
  await pageO.reload();
  await expect(pageO.getByText('2 members of 50')).toBeVisible();
  await expect(pageO.getByText(/joined E2E study group/)).toBeVisible();
  await ctxO.close();
  await ctxM.close();
});
