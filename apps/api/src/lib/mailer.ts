import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Every mail sent while NODE_ENV=test, newest last. Tests read links from here. */
export const testOutbox: Mail[] = [];

let transporter: Transporter | null = null;
function transport(): Transporter | null {
  const e = env();
  if (!e.SMTP_HOST) return null;
  transporter ??= nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: e.SMTP_PORT,
    secure: e.SMTP_PORT === 465,
    auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASS } : undefined,
  });
  return transporter;
}

export async function sendMail(mail: Mail): Promise<void> {
  if (env().NODE_ENV === 'test') {
    testOutbox.push(mail);
    return;
  }
  const t = transport();
  if (!t) {
    // Dev without SMTP: print the mail so links can be clicked from the terminal.
    logger.info(
      { to: mail.to, subject: mail.subject },
      `\n--- email (not sent: SMTP_HOST empty) ---\n${mail.text}\n---`,
    );
    return;
  }
  try {
    await t.sendMail({ from: env().MAIL_FROM, ...mail });
  } catch (err) {
    // Never fail the request because the mail provider is down; the user can ask for a new link.
    logger.error({ err, to: mail.to, subject: mail.subject }, 'email send failed');
  }
}

const shell = (title: string, body: string, cta: { href: string; label: string }) => `<!doctype html>
<html><body style="margin:0;background:#f5f7f6;font-family:Inter,Segoe UI,Arial,sans-serif;color:#10231c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#fff;border:1px solid #dfe6e2;border-radius:12px">
<tr><td style="padding:24px 24px 0;font-weight:700;font-size:18px;color:#0f3d2e">Lock-in</td></tr>
<tr><td style="padding:16px 24px 0"><h1 style="font-size:20px;margin:0 0 8px">${title}</h1>
<p style="font-size:15px;line-height:1.5;margin:0 0 24px">${body}</p>
<a href="${cta.href}" style="display:inline-block;background:#0f3d2e;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">${cta.label}</a>
<p style="font-size:13px;color:#5b6b64;margin:24px 0">Or paste this link into your browser:<br><span style="word-break:break-all">${cta.href}</span></p>
</td></tr></table></td></tr></table></body></html>`;

export function verifyEmailMail(to: string, name: string, link: string): Mail {
  return {
    to,
    subject: 'Confirm your email for Lock-in',
    text: `Hi ${name},\n\nConfirm your email to join leaderboards:\n${link}\n\nThe link works for 48 hours.`,
    html: shell(
      `Hi ${escapeHtml(name)}, confirm your email`,
      'Confirm your email so you can appear on leaderboards. The link works for 48 hours.',
      {
        href: link,
        label: 'Confirm email',
      },
    ),
  };
}

export function resetPasswordMail(to: string, name: string, link: string): Mail {
  return {
    to,
    subject: 'Reset your Lock-in password',
    text: `Hi ${name},\n\nReset your password here (valid for 30 minutes):\n${link}\n\nIf you didn't ask for this, ignore this email.`,
    html: shell(
      'Reset your password',
      `Hi ${escapeHtml(name)}, use the button below within 30 minutes. If you didn't ask for this, you can ignore this email.`,
      { href: link, label: 'Choose a new password' },
    ),
  };
}

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}
