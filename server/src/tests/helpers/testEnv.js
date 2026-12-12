/**
 * Shared hermetic test setup: in-memory MongoDB, fixed secrets, no real API keys,
 * fake embeddings. Import this module before any app module in a test file.
 */
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-for-hermetic-suite';
process.env.MISTRAL_API_KEY = 'test-mistral-key-never-used';
delete process.env.TAVILY_API_KEY;
delete process.env.MONGO_URI;
delete process.env.TRUST_PROXY;

let memoryServer = null;

export const startTestDb = async () => {
  memoryServer = await MongoMemoryServer.create();
  const uri = memoryServer.getUri();
  process.env.MONGODB_URI = uri;
  await mongoose.connect(uri);
  // Build declared indexes (unique email, usage counters) before tests rely on them.
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
  return uri;
};

export const stopTestDb = async () => {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
};

/**
 * Start a full HTTP + Socket.IO server on an ephemeral port.
 * @param {{ runAgentTurn?: Function }} [deps]
 */
export const startTestServer = async (deps = {}) => {
  const { createServer } = await import('../../app.js');
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
  const instance = createServer({ runAgentTurn: deps.runAgentTurn || fakeRunAgentTurn });
  await new Promise((resolve) => instance.server.listen(0, '127.0.0.1', resolve));
  const { port } = instance.server.address();
  return {
    ...instance,
    origin: `http://127.0.0.1:${port}`,
    baseUrl: `http://127.0.0.1:${port}/api`,
    close: async () => {
      instance.throttle.stop();
      instance.turns.cancelAll('test');
      instance.ingestion.cancelAll();
      await instance.ingestion.onIdle();
      await new Promise((resolve) => instance.io.close(() => resolve()));
    },
  };
};

/** Stand-in for runAgentTurn: streams "Echo: <input>" word by word. */
export const fakeRunAgentTurn = async ({ input, onToken = () => {}, onStatus = () => {} }) => {
  const content = `Echo: ${input}`;
  onStatus('thinking');
  onStatus('writing');
  for (const word of content.split(/(?<= )/)) onToken(word);
  return { content, sources: [], usedWebSearch: false, usedDocs: false, stopped: false };
};

/**
 * Deterministic embeddings: a 1024-d vector keyed on a few words, so similarity is predictable.
 */
export const fakeEmbeddingsClient = {
  embedQuery: async (text) => fakeVector(text),
  embedDocuments: async (texts) => texts.map(fakeVector),
};

export function fakeVector(text) {
  const vec = new Array(1024).fill(0);
  const lower = String(text).toLowerCase();
  if (/profit|financ|margin/.test(lower)) vec[0] = 1;
  if (/transformer|attention|model/.test(lower)) vec[1] = 1;
  if (vec.every((v) => v === 0)) vec[2] = 1;
  return vec;
}

export const createUserWithToken = async (overrides = {}) => {
  const { default: User } = await import('../../models/User.js');
  const { signToken } = await import('../../config/jwt.js');
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const user = await User.create({
    username: overrides.username || `tester_${unique.slice(-6)}`,
    email: overrides.email || `tester_${unique}@delvo.ai`,
    password: overrides.password || 'SecurePassword123!',
  });
  return { user, token: signToken(user._id) };
};

export const jsonRequest = async (url, { method = 'GET', token, body, headers = {} } = {}) => {
  const res = await fetch(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data, headers: res.headers };
};
