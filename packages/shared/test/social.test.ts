import { describe, expect, it } from 'vitest';
import {
  friendRequestInput,
  groupInput,
  INVITE_CODE_RE,
  inviteParams,
  makeInviteCode,
  searchQuery,
  usernameParams,
} from '../src/index.js';

describe('social schemas', () => {
  it('normalises usernames and invite codes', () => {
    expect(usernameParams.parse({ username: 'Ana_1' })).toEqual({ username: 'ana_1' });
    expect(usernameParams.safeParse({ username: 'a b' }).success).toBe(false);
    expect(inviteParams.parse({ code: 'abc234' })).toEqual({ code: 'ABC234' });
    expect(inviteParams.safeParse({ code: 'ABC10O' }).success).toBe(false);
    expect(friendRequestInput.parse({ username: ' Bob ' })).toEqual({ username: 'bob' });
  });

  it('checks group names and search text', () => {
    expect(groupInput.parse({ name: ' Study crew ' })).toEqual({ name: 'Study crew', description: '' });
    expect(groupInput.safeParse({ name: '' }).success).toBe(false);
    expect(groupInput.safeParse({ name: 'x'.repeat(41) }).success).toBe(false);
    expect(searchQuery.safeParse({ q: '  ' }).success).toBe(false);
  });

  it('makes valid invite codes', () => {
    for (let i = 0; i < 200; i++) expect(makeInviteCode()).toMatch(INVITE_CODE_RE);
    expect(makeInviteCode(() => 0)).toBe('AAAAAA');
    expect(makeInviteCode(() => 0.9999)).toBe('999999');
  });
});
