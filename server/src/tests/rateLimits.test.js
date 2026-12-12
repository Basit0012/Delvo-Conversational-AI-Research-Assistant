import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import {
  startTestDb,
  stopTestDb,
  startTestServer,
  createUserWithToken,
  jsonRequest,
  fakeEmbeddingsClient,
} from './helpers/testEnv.js';
import Chat from '../models/Chat.js';
import UsageCounter from '../models/UsageCounter.js';
import { setEmbeddingsClient } from '../services/embeddingService.js';
import { consumeDailyQuota } from '../services/usageService.js';
import { getTrustProxySetting } from '../config/limits.js';

const uploadTxt = (baseUrl, chatId, token, name = 'notes.txt') => {
  const form = new FormData();
  form.append('file', new Blob(['Some plain text for indexing.'], { type: 'text/plain' }), name);
  return fetch(`${baseUrl}/chats/${chatId}/files`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
};

describe('Rate limits and daily caps', () => {
  let srv;
  let baseUrl;

  before(async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '3';
    process.env.UPLOAD_RATE_LIMIT_MAX = '2';
    process.env.DAILY_MESSAGE_CAP = '2';
    process.env.DAILY_UPLOAD_CAP = '0';
    setEmbeddingsClient(fakeEmbeddingsClient);
    await startTestDb();
    srv = await startTestServer();
    baseUrl = srv.baseUrl;
  });

  after(async () => {
    setEmbeddingsClient(null);
    await srv?.close();
    await stopTestDb();
  });

  it('auth endpoints are rate limited per IP', async () => {
    const attempt = () =>
      jsonRequest(`${baseUrl}/auth/login`, {
        method: 'POST',
        body: { email: 'nobody@delvo.ai', password: 'WrongPassword123!' },
      });

    for (let i = 0; i < 3; i++) {
      assert.strictEqual((await attempt()).status, 401);
    }
    const limited = await attempt();
    assert.strictEqual(limited.status, 429);
    assert.match(limited.data.error, /Too many authentication attempts/);

    // Registration shares the same budget
    const reg = await jsonRequest(`${baseUrl}/auth/register`, {
      method: 'POST',
      body: { username: 'limited', email: 'limited@delvo.ai', password: 'Password123!' },
    });
    assert.strictEqual(reg.status, 429);
  });

  it('file uploads are rate limited per user', async () => {
    const { user, token } = await createUserWithToken();
    const chat = await Chat.create({ userId: user._id });

    assert.strictEqual((await uploadTxt(baseUrl, chat._id, token)).status, 202);
    assert.strictEqual((await uploadTxt(baseUrl, chat._id, token)).status, 202);
    const limited = await uploadTxt(baseUrl, chat._id, token);
    assert.strictEqual(limited.status, 429);

    // A different user has their own budget
    const other = await createUserWithToken();
    const otherChat = await Chat.create({ userId: other.user._id });
    assert.strictEqual((await uploadTxt(baseUrl, otherChat._id, other.token)).status, 202);
  });

  it('daily quota allows up to the cap, then refuses, per user and kind', async () => {
    const userId = new mongoose.Types.ObjectId();
    assert.strictEqual(await consumeDailyQuota(userId, 'message'), true);
    assert.strictEqual(await consumeDailyQuota(userId, 'message'), true);
    assert.strictEqual(await consumeDailyQuota(userId, 'message'), false);
    assert.strictEqual(await consumeDailyQuota(userId, 'message'), false);

    // Uploads cap is 0 (disabled) in this file
    assert.strictEqual(await consumeDailyQuota(userId, 'upload'), true);

    const counters = await UsageCounter.find({ userId }).lean();
    assert.strictEqual(counters.length, 1);
    assert.strictEqual(counters[0].messages, 2);
    assert.ok(counters[0].expiresAt > new Date());

    // Another user is unaffected
    assert.strictEqual(await consumeDailyQuota(new mongoose.Types.ObjectId(), 'message'), true);
  });

  it('concurrent quota consumption never exceeds the cap', async () => {
    const userId = new mongoose.Types.ObjectId();
    const results = await Promise.all(
      Array.from({ length: 10 }, () => consumeDailyQuota(userId, 'message'))
    );
    assert.strictEqual(results.filter(Boolean).length, 2);
  });

  it('TRUST_PROXY parsing', () => {
    const saved = process.env.TRUST_PROXY;
    try {
      delete process.env.TRUST_PROXY;
      assert.strictEqual(getTrustProxySetting(), false);
      process.env.TRUST_PROXY = 'true';
      assert.strictEqual(getTrustProxySetting(), true);
      process.env.TRUST_PROXY = '2';
      assert.strictEqual(getTrustProxySetting(), 2);
      process.env.TRUST_PROXY = 'loopback, 10.0.0.0/8';
      assert.strictEqual(getTrustProxySetting(), 'loopback, 10.0.0.0/8');
    } finally {
      if (saved === undefined) delete process.env.TRUST_PROXY;
      else process.env.TRUST_PROXY = saved;
    }
  });
});
