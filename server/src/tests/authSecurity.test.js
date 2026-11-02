import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

// Ensure test environment before importing app so index.js does not start standalone listener
process.env.NODE_ENV = 'test';

import { getJwtSecret } from '../config/jwt.js';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';

describe('Phase 1 — Security & Authentication Verification', () => {
  let app;
  let server;
  let baseUrl;
  const createdUserIds = [];

  before(async () => {
    const appModule = await import('../index.js');
    app = appModule.app;
    await connectDB();

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://localhost:${port}/api`;
  });

  after(async () => {
    if (createdUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  it('1. getJwtSecret should throw when JWT_SECRET is unset or blank', () => {
    const originalSecret = process.env.JWT_SECRET;
    try {
      delete process.env.JWT_SECRET;
      assert.throws(
        () => getJwtSecret(),
        /JWT_SECRET environment variable is missing or empty/
      );

      process.env.JWT_SECRET = '   ';
      assert.throws(
        () => getJwtSecret(),
        /JWT_SECRET environment variable is missing or empty/
      );
    } finally {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  it('2. getJwtSecret should return the configured secret without fallback to dev string', () => {
    const secret = getJwtSecret();
    assert.ok(secret && secret.length > 0);
    assert.strictEqual(secret, process.env.JWT_SECRET.trim());
  });

  it('3. POST /api/auth/social-login must reject unverified payloads with 501 Not Implemented', async () => {
    const attackPayload = {
      provider: 'google',
      email: 'admin_victim@delvo.ai',
      username: 'TargetAdmin',
    };

    const res = await fetch(`${baseUrl}/auth/social-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(attackPayload),
    });

    assert.strictEqual(res.status, 501, 'Social login bypass must be blocked with HTTP 501');
    const data = await res.json();
    assert.strictEqual(data.token, undefined, 'No token must ever be minted by social-login');
    assert.strictEqual(data.user, undefined, 'No user must be created or returned by social-login');
    assert.match(data.error, /Social authentication is disabled/i);

    // Verify victim user was not created in MongoDB
    const victim = await User.findOne({ email: attackPayload.email });
    assert.strictEqual(victim, null, 'No user account should be created from unverified social login');
  });

  it('4. Protected routes (/api/auth/me) must reject tampered, missing, or malformed JWTs', async () => {
    // Missing Authorization header
    const noHeaderRes = await fetch(`${baseUrl}/auth/me`);
    assert.strictEqual(noHeaderRes.status, 401);

    // Invalid format
    const badFormatRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: 'Basic someCredentials123' },
    });
    assert.strictEqual(badFormatRes.status, 401);

    // Tampered token signature
    const tamperedRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.tampered_signature' },
    });
    assert.strictEqual(tamperedRes.status, 401);
  });

  it('5. Normal registration and login flow must succeed with verified password and JWT', async () => {
    const testEmail = `sec_test_${Date.now()}@delvo.ai`;
    const testPassword = 'SecurePassword123!';

    // Register
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'SecurityTester',
        email: testEmail,
        password: testPassword,
      }),
    });

    assert.strictEqual(regRes.status, 201);
    const regData = await regRes.json();
    assert.ok(regData.token, 'Registration must issue a valid token');
    assert.ok(regData.user?._id, 'Registration must return created user');
    assert.strictEqual(regData.user.password, undefined, 'Password hash must never be returned');
    createdUserIds.push(regData.user._id);

    // Verify authenticated access with issued token
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    assert.strictEqual(meRes.status, 200);
    const meData = await meRes.json();
    assert.strictEqual(meData.user.email, testEmail);

    // Verify invalid password fails login
    const badLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        password: 'WrongPassword!',
      }),
    });
    assert.strictEqual(badLoginRes.status, 401);

    // Verify correct password succeeds login
    const goodLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
      }),
    });
    assert.strictEqual(goodLoginRes.status, 200);
    const loginData = await goodLoginRes.json();
    assert.ok(loginData.token);
  });
});

