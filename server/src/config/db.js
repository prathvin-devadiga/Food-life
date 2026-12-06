import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let memoryServer = null;
let usingMemoryServer = false;

export async function connectDB(uriOverride) {
  const configuredUri = uriOverride || process.env.MONGODB_URI;

  if (configuredUri) {
    usingMemoryServer = false;
    await mongoose.connect(configuredUri);
    console.log('[db] Connected to MongoDB via MONGODB_URI');
    return { uri: configuredUri, isDemoMode: false };
  }

  // Zero-setup demo mode fallback using mongodb-memory-server
  usingMemoryServer = true;
  memoryServer = await MongoMemoryServer.create();
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  console.log('[db] Connected to in-memory MongoDB (demo mode)');
  return { uri: memUri, isDemoMode: true };
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  usingMemoryServer = false;
}

export function isUsingMemoryServer() {
  return usingMemoryServer;
}
