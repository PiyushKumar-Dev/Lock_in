import { env } from './config/env.js';
import { connectDb, disconnectDb } from './db/connect.js';
import { logger } from './lib/logger.js';
import { createApp } from './app.js';
import cron from 'node-cron';
import { runTick } from './jobs/tick.js';

/**
 * MONGODB_URI=memory (development only) starts a local MongoDB from the mongodb-memory-server dev
 * dependency, with data kept in apps/api/.data so it survives restarts. No Docker or Atlas needed.
 */
async function resolveMongoUri(uri: string, nodeEnv: string): Promise<string> {
  if (uri !== 'memory') return uri;
  if (nodeEnv === 'production') throw new Error('MONGODB_URI=memory is for local development only');
  const { mkdirSync } = await import('node:fs');
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const { fileURLToPath } = await import('node:url');
  const dbPath = fileURLToPath(new URL('../.data', import.meta.url));
  mkdirSync(dbPath, { recursive: true });
  const mongod = await MongoMemoryServer.create({
    instance: { dbPath, storageEngine: 'wiredTiger', port: 27018 },
  });
  logger.info({ dbPath }, 'using local dev MongoDB (MONGODB_URI=memory)');
  process.on('exit', () => void mongod.stop());
  return mongod.getUri('lockin');
}

async function main() {
  const cfg = env();
  // autoIndex builds any missing index at boot (idempotent, cheap at this scale).
  await connectDb(await resolveMongoUri(cfg.MONGODB_URI, cfg.NODE_ENV));
  const server = createApp().listen(cfg.PORT, () =>
    logger.info({ port: cfg.PORT, env: cfg.NODE_ENV }, 'api listening'),
  );

  // The hourly job (finalise days, milestones, streak reminders). noOverlap: a slow run is never doubled.
  const job = cfg.CRON_ENABLED
    ? cron.schedule(
        '0 * * * *',
        () => void runTick().catch((err) => logger.error({ err }, 'cron tick failed')),
        {
          name: 'tick',
          noOverlap: true,
        },
      )
    : null;

  const shutdown = (signal: string) => {
    void job?.stop();
    logger.info({ signal }, 'shutting down');
    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.fatal({ err }, 'failed to start');
  process.exit(1);
});
