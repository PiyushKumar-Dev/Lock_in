/// <reference types="vitest/config" />
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Fills in the service worker's file list at build time (step 7): every built file plus the public
 * icons and manifest, and a version taken from the build, so each deploy gets a fresh cache.
 */
function precacheServiceWorker(): Plugin {
  let files: string[] = [];
  let outDir = 'dist';
  return {
    name: 'lockin-precache-sw',
    apply: 'build',
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    generateBundle(_opts, bundle) {
      files = Object.keys(bundle)
        .filter((f) => !f.endsWith('.map') && f !== 'index.html')
        .map((f) => `/${f}`);
    },
    // public/ files (sw.js among them) are copied as-is, so the list is added after the build is written.
    closeBundle() {
      const swPath = path.join(outDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;
      const extra = ['/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png'];
      const version = Date.now().toString(36);
      const head = `self.__PRECACHE__ = ${JSON.stringify({ version, files: [...files, ...extra] })};\n`;
      fs.writeFileSync(swPath, head + fs.readFileSync(swPath, 'utf8'));
    },
  };
}

/** Puts the public site address into index.html (canonical link and social-preview tags). */
function siteUrl(url: string): Plugin {
  return {
    name: 'lockin-site-url',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', url.replace(/\/$/, '')),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [
      react(),
      tailwindcss(),
      siteUrl(env.VITE_SITE_URL || 'http://localhost:5173'),
      precacheServiceWorker(),
    ],
    server: {
      port: 5173,
      // Same as the Vercel rewrite in production: the browser only ever talks to one origin.
      proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: false } },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['src/test/setup.ts'],
      css: false,
    },
  };
});
