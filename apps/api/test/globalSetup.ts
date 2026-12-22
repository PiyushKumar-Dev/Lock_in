import { MongoMemoryServer } from 'mongodb-memory-server';

let mongod: MongoMemoryServer | undefined;

// Starts one in-memory MongoDB for the whole run. Each test file uses its own database on it.
// Set MONGOMS_SYSTEM_BINARY to use a local mongod instead of downloading one.
export async function setup() {
  mongod = await MongoMemoryServer.create();
  process.env.TEST_MONGO_URI = mongod.getUri();
}

export async function teardown() {
  await mongod?.stop();
}
