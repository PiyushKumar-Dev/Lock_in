import { expect, test } from '@playwright/test';
import { apiUser, login, uniqueName } from './helpers';

test('send a friend request from a profile link and accept it', async ({ browser, request }) => {
  const a = await apiUser(request, uniqueName('e2ea'));
  const b = await apiUser(request, uniqueName('e2eb'));

  // A opens B's profile link and adds them.
  const ctxA = await browser.newContext();
  const pageA = await ctxA.newPage();
  await login(pageA, a.email);
  await pageA.goto(`/u/${b.username}`);
  await pageA.getByRole('button', { name: 'Add friend' }).click();
  await expect(pageA.getByRole('button', { name: /Cancel request/ })).toBeVisible();

  // B sees the request (bell and Requests tab) and accepts.
  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  await login(pageB, b.email);
  await expect(pageB.getByRole('button', { name: /Notifications, \d+ unread/ })).toBeVisible();
  await pageB.goto('/friends?tab=requests');
  await pageB.getByRole('button', { name: 'Accept' }).click();
  await pageB.goto('/friends');
  await expect(pageB.getByRole('link', { name: `E2E ${a.username}` })).toBeVisible();

  // And A now sees B as a friend.
  await pageA.goto('/friends');
  await expect(pageA.getByRole('link', { name: `E2E ${b.username}` })).toBeVisible();
  await ctxA.close();
  await ctxB.close();
});
