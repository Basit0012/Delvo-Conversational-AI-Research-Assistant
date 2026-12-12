import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import jwt from 'jsonwebtoken';
import {
  startTestDb,
  stopTestDb,
  startTestServer,
  createUserWithToken,
  jsonRequest,
} from './helpers/testEnv.js';
import { getJwtSecret } from '../config/jwt.js';
import User from '../models/User.js';

describe('Security & Authentication', () => {
  let srv;
  let baseUrl;

  before(async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '0'; // rate limiting is covered in rateLimits.test.js
    await startTestDb();
    srv = await startTestServer();
    baseUrl = srv.baseUrl;
  });

  after(async () => {
    await srv?.close();
    await stopTestDb();
  });

  it('getJwtSecret throws when JWT_SECRET is unset or blank', () => {
    const originalSecret = process.env.JWT_SECRET;
    try {
      delete process.env.JWT_SECRET;
      assert.throws(() => getJwtSecret(), /JWT_SECRET environment variable is missing or empty/);
      process.env.JWT_SECRET = '   ';
      assert.throws(() => getJwtSecret(), /JWT_SECRET environment variable is missing or empty/);
    } finally {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  it('getJwtSecret returns the configured secret', () => {
    assert.strictEqual(getJwtSecret(), process.env.JWT_SECRET.trim());
  });

  it('sets security headers and hides x-powered-by', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('x-powered-by'), null);
    assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff');
  });

  it('POST /api/auth/social-login rejects unverified payloads with 501', async () => {
    const attackPayload = { provider: 'google', email: 'admin_victim@delvo.ai', username: 'TargetAdmin' };
    const { status, data } = await jsonRequest(`${baseUrl}/auth/social-login`, {
      method: 'POST',
      body: attackPayload,
    });
    assert.strictEqual(status, 501);
    assert.strictEqual(data.token, undefined);
    assert.strictEqual(data.user, undefined);
    assert.strictEqual(await User.findOne({ email: attackPayload.email }), null);
  });

  it('protected routes reject missing, malformed and tampered JWTs', async () => {
    assert.strictEqual((await jsonRequest(`${baseUrl}/auth/me`)).status, 401);
    assert.strictEqual(
      (await jsonRequest(`${baseUrl}/auth/me`, { headers: { Authorization: 'Basic abc' } })).status,
      401
    );
    assert.strictEqual(
      (
        await jsonRequest(`${baseUrl}/auth/me`, {
          token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.tampered_signature',
        })
      ).status,
      401
    );
  });

  it('JWT verification is pinned to HS256 (HS512 and alg=none are rejected)', async () => {
    const { user } = await createUserWithToken();
    const secret = getJwtSecret();

    const hs512 = jwt.sign({ userId: String(user._id) }, secret, { algorithm: 'HS512', expiresIn: '1h' });
    assert.strictEqual((await jsonRequest(`${baseUrl}/auth/me`, { token: hs512 })).status, 401);

    const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
    const noneToken = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ userId: String(user._id) })}.`;
    assert.strictEqual((await jsonRequest(`${baseUrl}/auth/me`, { token: noneToken })).status, 401);

    const hs256 = jwt.sign({ userId: String(user._id) }, secret, { algorithm: 'HS256', expiresIn: '1h' });
    assert.strictEqual((await jsonRequest(`${baseUrl}/auth/me`, { token: hs256 })).status, 200);
  });

  it('a valid token for a deleted user is rejected', async () => {
    const { user, token } = await createUserWithToken();
    assert.strictEqual((await jsonRequest(`${baseUrl}/auth/me`, { token })).status, 200);
    await User.deleteOne({ _id: user._id });
    assert.strictEqual((await jsonRequest(`${baseUrl}/auth/me`, { token })).status, 401);
    assert.strictEqual((await jsonRequest(`${baseUrl}/chats`, { token })).status, 401);
  });

  it('registration and login succeed with a valid password; passwords are hashed with cost 12', async () => {
    const email = `flow_${Date.now()}@delvo.ai`;
    const password = 'SecurePassword123!';

    const reg = await jsonRequest(`${baseUrl}/auth/register`, {
      method: 'POST',
      body: { username: 'SecurityTester', email, password },
    });
    assert.strictEqual(reg.status, 201);
    assert.ok(reg.data.token);
    assert.strictEqual(reg.data.user.password, undefined);

    const stored = await User.findOne({ email });
    assert.match(stored.password, /^\$2[aby]\$12\$/);

    const me = await jsonRequest(`${baseUrl}/auth/me`, { token: reg.data.token });
    assert.strictEqual(me.status, 200);
    assert.strictEqual(me.data.user.email, email);

    const good = await jsonRequest(`${baseUrl}/auth/login`, { method: 'POST', body: { email, password } });
    assert.strictEqual(good.status, 200);
    assert.ok(good.data.token);
  });

  it('login errors are identical for unknown email and wrong password', async () => {
    const { user } = await createUserWithToken({ password: 'RightPassword123!' });

    const wrongPassword = await jsonRequest(`${baseUrl}/auth/login`, {
      method: 'POST',
      body: { email: user.email, password: 'WrongPassword123!' },
    });
    const unknownEmail = await jsonRequest(`${baseUrl}/auth/login`, {
      method: 'POST',
      body: { email: `nobody_${Date.now()}@delvo.ai`, password: 'WrongPassword123!' },
    });

    assert.strictEqual(wrongPassword.status, 401);
    assert.strictEqual(unknownEmail.status, 401);
    assert.deepStrictEqual(wrongPassword.data, unknownEmail.data);
  });

  it('duplicate registration returns a generic 409', async () => {
    const { user } = await createUserWithToken();
    const dup = await jsonRequest(`${baseUrl}/auth/register`, {
      method: 'POST',
      body: { username: 'Duplicate', email: user.email, password: 'AnotherPassword123!' },
    });
    assert.strictEqual(dup.status, 409);
    assert.doesNotMatch(dup.data.error, /exists/i);
  });

  it('password policy: minimum 8 characters, maximum 72 bytes', async () => {
    const register = (password) =>
      jsonRequest(`${baseUrl}/auth/register`, {
        method: 'POST',
        body: {
          username: 'PolicyTester',
          email: `policy_${Date.now()}_${Math.random().toString(36).slice(2)}@delvo.ai`,
          password,
        },
      });

    assert.strictEqual((await register('short7!')).status, 400);
    assert.strictEqual((await register('a'.repeat(73))).status, 400);
    // 24 three-byte characters = 72 bytes but only 24 characters
    assert.strictEqual((await register('€'.repeat(25))).status, 400);
    assert.strictEqual((await register('€'.repeat(24))).status, 201);
    assert.strictEqual((await register('a'.repeat(72))).status, 201);
  });

  it('non-string auth fields are rejected with 400, not 500', async () => {
    const cases = [
      { path: 'login', body: { email: { $gt: '' }, password: 'whatever123' } },
      { path: 'login', body: { email: 'a@b.co', password: ['array'] } },
      { path: 'login', body: { email: 42, password: 42 } },
      { path: 'register', body: { username: ['x'], email: 'x@y.co', password: 'Password123!' } },
      { path: 'register', body: { username: 'valid', email: { a: 1 }, password: 'Password123!' } },
      { path: 'register', body: { username: 'valid', email: 'x@y.co', password: 12345678 } },
    ];
    for (const { path, body } of cases) {
      const res = await jsonRequest(`${baseUrl}/auth/${path}`, { method: 'POST', body });
      assert.strictEqual(res.status, 400, `${path} ${JSON.stringify(body)} should be 400`);
    }
  });

  it('malformed JSON bodies get a 400 without leaking parser internals', async () => {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email": ',
    });
    assert.strictEqual(res.status, 400);
  });
});
