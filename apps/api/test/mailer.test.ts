import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetEnvCache } from '../src/config/env.js';
import { parseFrom, sendMail, testOutbox } from '../src/lib/mailer.js';

const mail = { to: 'friend@example.com', subject: 'Hi', text: 'Hello', html: '<p>Hello</p>' };

afterEach(() => {
  delete process.env.BREVO_API_KEY;
  delete process.env.MAIL_FROM;
  resetEnvCache();
  vi.unstubAllGlobals();
});

describe('mailer', () => {
  it('reads a "Name <email>" sender', () => {
    expect(parseFrom('Lock-in <no-reply@example.com>')).toEqual({
      name: 'Lock-in',
      email: 'no-reply@example.com',
    });
    expect(parseFrom('"Lock in" <a@b.co>')).toEqual({ name: 'Lock in', email: 'a@b.co' });
    expect(parseFrom('a@b.co')).toEqual({ email: 'a@b.co' });
  });

  it("sends through Brevo's HTTPS API when BREVO_API_KEY is set", async () => {
    Object.assign(process.env, { BREVO_API_KEY: 'test-key', MAIL_FROM: 'Lock-in <hello@example.com>' });
    resetEnvCache();
    const fetch = vi.fn().mockResolvedValue(new Response('{"messageId":"x"}', { status: 201 }));
    vi.stubGlobal('fetch', fetch);
    await sendMail(mail);
    expect(testOutbox).toHaveLength(0);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.headers['api-key']).toBe('test-key');
    expect(JSON.parse(init.body)).toEqual({
      sender: { name: 'Lock-in', email: 'hello@example.com' },
      to: [{ email: 'friend@example.com' }],
      subject: 'Hi',
      htmlContent: '<p>Hello</p>',
    });
  });

  it('never throws when the provider fails', async () => {
    process.env.BREVO_API_KEY = 'test-key';
    resetEnvCache();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('bad key', { status: 401 })));
    await expect(sendMail(mail)).resolves.toBeUndefined();
  });
});
