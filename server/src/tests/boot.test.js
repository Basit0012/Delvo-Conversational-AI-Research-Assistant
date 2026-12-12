import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startTestDb, stopTestDb } from './helpers/testEnv.js';
import { createTavilyTool, WEB_SEARCH_UNAVAILABLE_MESSAGE } from '../agent/tavilyTool.js';

const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.js');
const APP_ENV_KEYS = [
  'TAVILY_API_KEY',
  'MONGO_URI',
  'NODE_ENV',
  'CLIENT_URL',
  'TRUST_PROXY',
  'JWT_EXPIRES_IN',
  'MISTRAL_MODEL',
];

describe('Server boot', () => {
  let mongoUri;
  let emptyCwd;

  before(async () => {
    mongoUri = await startTestDb();
    // Run the child from an empty directory so dotenv finds no .env to fill in keys.
    emptyCwd = await mkdtemp(path.join(os.tmpdir(), 'delvo-boot-'));
  });

  after(async () => {
    await stopTestDb();
    await rm(emptyCwd, { recursive: true, force: true });
  });

  it('boots with only MONGODB_URI, JWT_SECRET and MISTRAL_API_KEY (no TAVILY_API_KEY)', async () => {
    const env = { ...process.env };
    for (const key of APP_ENV_KEYS) delete env[key];
    Object.assign(env, {
      MONGODB_URI: mongoUri,
      JWT_SECRET: 'boot-test-secret',
      MISTRAL_API_KEY: 'boot-test-mistral-key',
      PORT: '0',
    });

    const child = spawn(process.execPath, [ENTRY], { cwd: emptyCwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));

    try {
      const port = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Server did not start:\n${output}`)), 20000);
        const check = () => {
          const match = output.match(/listening on port (\d+)/);
          if (match) {
            clearTimeout(timer);
            resolve(Number(match[1]));
          }
        };
        child.stdout.on('data', check);
        child.once('exit', (code) => {
          clearTimeout(timer);
          reject(new Error(`Server exited early with code ${code}:\n${output}`));
        });
      });

      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      assert.strictEqual(res.status, 200);
      assert.match(output, /TAVILY_API_KEY is not set/);

      if (process.platform !== 'win32') {
        // Graceful shutdown on SIGTERM exits cleanly
        const exitCode = await new Promise((resolve) => {
          child.once('exit', (code) => resolve(code));
          child.kill('SIGTERM');
        });
        assert.strictEqual(exitCode, 0, output);
        assert.match(output, /Shutdown complete/);
      }
    } finally {
      if (child.exitCode === null) child.kill();
    }
  });

  it('the web search tool reports "unavailable" without TAVILY_API_KEY instead of throwing', async () => {
    const saved = process.env.TAVILY_API_KEY;
    delete process.env.TAVILY_API_KEY;
    try {
      let captured = null;
      const searchTool = createTavilyTool({ onResults: (s) => (captured = s) });
      const result = await searchTool.invoke({ query: 'latest news' });
      assert.strictEqual(result, WEB_SEARCH_UNAVAILABLE_MESSAGE);
      assert.strictEqual(captured, null);
    } finally {
      if (saved !== undefined) process.env.TAVILY_API_KEY = saved;
    }
  });

  it('the web search tool formats results from an injected client (no network)', async () => {
    let sources = null;
    const searchTool = createTavilyTool({
      client: {
        search: async () => ({ results: [{ title: 'T', url: 'https://example.com', content: 'S' }] }),
      },
      onResults: (s) => (sources = s),
    });
    const result = await searchTool.invoke({ query: 'q' });
    assert.match(result, /^\[1\] T\nURL: https:\/\/example.com/);
    assert.deepStrictEqual(sources, [{ kind: 'web', title: 'T', url: 'https://example.com', snippet: 'S' }]);
  });
});
