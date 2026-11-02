import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

// Ensure test environment before importing app so index.js does not start standalone listener
process.env.NODE_ENV = 'test';

import { connectDB } from '../config/db.js';
import { getJwtSecret } from '../config/jwt.js';
import User from '../models/User.js';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import UploadedFile from '../models/UploadedFile.js';
import FileChunk from '../models/FileChunk.js';
import jwt from 'jsonwebtoken';

describe('Phase 2 — Data Integrity & Backend Performance Verification', () => {
  let app;
  let server;
  let baseUrl;
  let testUser;
  let userToken;
  const createdChatIds = [];

  before(async () => {
    const appModule = await import('../index.js');
    app = appModule.app;
    await connectDB();

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://localhost:${port}/api`;

    // Create test user
    const testEmail = `data_integrity_${Date.now()}@delvo.ai`;
    testUser = await User.create({
      username: 'DataTester',
      email: testEmail,
      password: 'SecurePassword123!',
    });

    const secret = getJwtSecret();
    userToken = jwt.sign({ userId: testUser._id }, secret, { expiresIn: '1h' });
  });

  after(async () => {
    if (createdChatIds.length > 0) {
      await FileChunk.deleteMany({ chatId: { $in: createdChatIds } });
      await UploadedFile.deleteMany({ chatId: { $in: createdChatIds } });
      await Message.deleteMany({ chatId: { $in: createdChatIds } });
      await Chat.deleteMany({ _id: { $in: createdChatIds } });
    }
    if (testUser) {
      await User.findByIdAndDelete(testUser._id);
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  it('1. Email validation in User model should accept modern 4+ character TLDs and reject invalid formats', async () => {
    // Valid emails with 2, 3, 4, 5, 10+ char TLDs
    const validEmails = [
      `test_${Date.now()}_1@example.io`,
      `test_${Date.now()}_2@delvo.ai`,
      `test_${Date.now()}_3@startup.info`,
      `test_${Date.now()}_4@company.cloud`,
      `test_${Date.now()}_5@research.technology`,
    ];

    for (const email of validEmails) {
      const u = new User({
        username: 'ValidUser',
        email,
        password: 'Password123!',
      });
      const validationError = u.validateSync();
      assert.strictEqual(validationError, undefined, `Email "${email}" should be valid`);
    }

    // Invalid emails that must be rejected
    const invalidEmails = [
      'plainaddress',
      '@missingusername.com',
      'username@.com',
      'username@domain',
      'username@domain.c', // 1-character TLD is invalid
      'username@domain..com',
    ];

    for (const email of invalidEmails) {
      const u = new User({
        username: 'InvalidUser',
        email,
        password: 'Password123!',
      });
      const err = u.validateSync();
      assert.ok(err?.errors?.email, `Email "${email}" should fail validation`);
    }
  });

  it('2. DELETE /api/chats/:id must cascade delete messages, uploaded files, and vector chunks', async () => {
    // 1. Create a chat thread
    const chat = await Chat.create({
      userId: testUser._id,
      title: 'Cascade Delete Test Chat',
    });
    createdChatIds.push(chat._id);

    // 2. Create message in chat
    const msg = await Message.create({
      chatId: chat._id,
      role: 'user',
      content: 'Hello cascade test',
    });

    // 3. Create uploaded file record
    const file = await UploadedFile.create({
      chatId: chat._id,
      userId: testUser._id,
      fileName: 'cascade_doc.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      status: 'ready',
      chunkCount: 2,
    });

    // 4. Create vector chunks for this chat and file
    const dummyVec = new Array(1024).fill(0.01);
    await FileChunk.insertMany([
      {
        chatId: chat._id,
        fileId: file._id,
        text: 'Chunk 1 content',
        embedding: dummyVec,
        chunkIndex: 0,
        metadata: { fileName: file.fileName },
      },
      {
        chatId: chat._id,
        fileId: file._id,
        text: 'Chunk 2 content',
        embedding: dummyVec,
        chunkIndex: 1,
        metadata: { fileName: file.fileName },
      },
    ]);

    // Verify records exist in MongoDB before delete
    assert.strictEqual(await Message.countDocuments({ chatId: chat._id }), 1);
    assert.strictEqual(await UploadedFile.countDocuments({ chatId: chat._id }), 1);
    assert.strictEqual(await FileChunk.countDocuments({ chatId: chat._id }), 2);

    // 5. Send DELETE request
    const delRes = await fetch(`${baseUrl}/chats/${chat._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(delRes.status, 200);
    const delData = await delRes.json();
    assert.strictEqual(delData.chatId, chat._id.toString());

    // 6. Verify full cascade cleanup in MongoDB
    assert.strictEqual(await Chat.findById(chat._id), null, 'Chat document must be deleted');
    assert.strictEqual(await Message.countDocuments({ chatId: chat._id }), 0, 'Messages must be deleted');
    assert.strictEqual(await UploadedFile.countDocuments({ chatId: chat._id }), 0, 'Uploaded files must be deleted');
    assert.strictEqual(await FileChunk.countDocuments({ chatId: chat._id }), 0, 'File chunks must be deleted');
  });

  it('3. connectDB should fail fast in production if neither MONGODB_URI nor MONGO_URI is set', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalMongoUri = process.env.MONGO_URI;
    const originalMongodbUri = process.env.MONGODB_URI;

    try {
      process.env.NODE_ENV = 'production';
      delete process.env.MONGO_URI;
      delete process.env.MONGODB_URI;

      await assert.rejects(
        async () => connectDB(),
        /Refusing to default to localhost in production/
      );
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
      if (originalMongoUri) process.env.MONGO_URI = originalMongoUri;
      if (originalMongodbUri) process.env.MONGODB_URI = originalMongodbUri;
    }
  });

  it('4. DELETE /api/chats/:id should validate ObjectId format and enforce user ownership', async () => {
    // 4.1 Invalid ObjectId format returns 400
    const badIdRes = await fetch(`${baseUrl}/chats/not-a-valid-object-id`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(badIdRes.status, 400);
    const badIdData = await badIdRes.json();
    assert.match(badIdData.error, /Invalid chat ID format/);

    // 4.2 Non-existent or unauthorized chat ID returns 404
    const nonExistentId = new mongoose.Types.ObjectId();
    const notFoundRes = await fetch(`${baseUrl}/chats/${nonExistentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(notFoundRes.status, 404);
  });

  it('5. searchFileChunks should return empty array early when no chunks exist for chat', async () => {
    const { searchFileChunks } = await import('../services/embeddingService.js');
    const emptyChatId = new mongoose.Types.ObjectId();
    const results = await searchFileChunks({ chatId: emptyChatId, query: 'quantum computing' });
    assert.deepStrictEqual(results, []);
  });

  it('6. searchFileChunks query is capped at 500 chunks to prevent memory exhaustion', async () => {
    const { searchFileChunks } = await import('../services/embeddingService.js');
    const dummyChatId = new mongoose.Types.ObjectId();

    const originalFind = FileChunk.find;
    let capturedLimit = null;
    FileChunk.find = function (...args) {
      const query = originalFind.apply(this, args);
      const originalLimit = query.limit;
      query.limit = function (limitVal) {
        capturedLimit = limitVal;
        return originalLimit.call(this, limitVal);
      };
      return query;
    };

    try {
      await searchFileChunks({ chatId: dummyChatId, query: 'test query' });
    } finally {
      FileChunk.find = originalFind;
    }

    assert.strictEqual(capturedLimit, 500, 'Query should explicitly limit chunks to 500');
  });
});
