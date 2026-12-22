import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The hosting config (vercel.json) only lets the browser run inline scripts whose SHA-256 it lists.
 * If the inline theme script in index.html changes, the hash must change too, or the theme breaks in
 * production. This test fails with the new hash to paste in.
 */
describe('Content-Security-Policy', () => {
  it('allows exactly the inline scripts in index.html', () => {
    const root = resolve(__dirname, '../..');
    const html = readFileSync(resolve(root, 'index.html'), 'utf8');
    const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8')) as {
      headers: { headers: { key: string; value: string }[] }[];
    };
    const csp = vercel.headers
      .flatMap((h) => h.headers)
      .find((h) => h.key === 'Content-Security-Policy')!.value;
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
      (m) => `'sha256-${createHash('sha256').update(m[1]!).digest('base64')}'`,
    );
    expect(inline.length).toBeGreaterThan(0);
    const allowed = csp.match(/'sha256-[^']+'/g) ?? [];
    expect(allowed.sort()).toEqual(inline.sort());
    expect(csp).toContain("frame-ancestors 'none'");
  });
});
