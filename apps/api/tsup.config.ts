import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  clean: true,
  sourcemap: true,
  // bundle the shared workspace package so the deployed API has no workspace link at runtime
  noExternal: ['@lockin/shared'],
});
