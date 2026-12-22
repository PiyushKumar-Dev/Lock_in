import mongoose from 'mongoose';
import { logger } from '../lib/logger.js';

mongoose.set('strictQuery', true);

export async function connectDb(uri: string, opts: { autoIndex?: boolean } = {}) {
  await mongoose.connect(uri, {
    autoIndex: opts.autoIndex ?? true,
    serverSelectionTimeoutMS: 10_000,
  });
  logger.info({ db: mongoose.connection.name }, 'mongo connected');
  return mongoose.connection;
}

export async function disconnectDb() {
  await mongoose.disconnect();
}

export const dbState = () => (mongoose.connection.readyState === 1 ? 'up' : 'down');
