import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import {
  startTestDb,
  stopTestDb,
  startTestServer,
  createUserWithToken,
  jsonRequest,
} from './helpers/testEnv.js';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import UploadedFile from '../models/UploadedFile.js';
import FileChunk from '../models/FileChunk.js';
import { searchFileChunks } from '../services/embeddingService.js';

describe('Data integrity & route validation', () => {
  let srv;
  let baseUrl;
  let testUser;
  let userToken;

  before(async () => {
    await startTestDb();
    srv = await startTestServer();
    baseUrl = srv.baseUrl;
    ({ user: testUser, token: userToken } = await createUserWithToken());
  });

  after(async () => {
    await srv?.close();
    await stopTestDb();
  });

  it('User email validation accepts modern TLDs and rejects invalid formats', () => {
    const valid = ['a@example.io', 'b@delvo.ai', 'c@startup.info', 'd@company.cloud', 'e@research.technology'];
    for (const email of valid) {
      const u = new User({ username: 'ValidUser', email, password: 'Password123!' });
      assert.strictEqual(u.validateSync(), undefined, `Email "${email}" should be valid`);
    }
    const invalid = ['plainaddress', '@missing.com', 'u@.com', 'u@domain', 'u@domain.c', 'u@domain..com'];
    for (const email of invalid) {
      const u = new User({ username: 'InvalidUser', email, password: 'Password123!' });
      assert.ok(u.validateSync()?.errors?.email, `Email "${email}" should fail validation`);
    }
  });

  it('redundant single-field indexes are gone; compound indexes remain', () => {
    const hasIndex = (model, keys) =>
      model.schema.indexes().some(([fields]) => JSON.stringify(fields) === JSON.stringify(keys));

    assert.ok(!hasIndex(Chat, { userId: 1 }));
    assert.ok(hasIndex(Chat, { userId: 1, updatedAt: -1 }));
    assert.ok(!hasIndex(Message, { chatId: 1 }));
    assert.ok(hasIndex(Message, { chatId: 1, createdAt: 1 }));
    assert.ok(!hasIndex(FileChunk, { chatId: 1 }));
    assert.ok(hasIndex(FileChunk, { chatId: 1, fileId: 1 }));
    assert.ok(!hasIndex(UploadedFile, { status: 1 }));
  });

  it('DELETE /api/chats/:id cascades messages, uploaded files and vector chunks', async () => {
    const chat = await Chat.create({ userId: testUser._id, title: 'Cascade Delete Test Chat' });
    await Message.create({ chatId: chat._id, role: 'user', content: 'Hello cascade test' });
    const file = await UploadedFile.create({
      chatId: chat._id,
      userId: testUser._id,
      fileName: 'cascade_doc.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      status: 'ready',
      chunkCount: 2,
    });
    const vec = new Array(1024).fill(0.01);
    await FileChunk.insertMany([
      { chatId: chat._id, fileId: file._id, text: 'Chunk 1', embedding: vec, chunkIndex: 0 },
      { chatId: chat._id, fileId: file._id, text: 'Chunk 2', embedding: vec, chunkIndex: 1 },
    ]);

    const del = await jsonRequest(`${baseUrl}/chats/${chat._id}`, { method: 'DELETE', token: userToken });
    assert.strictEqual(del.status, 200);
    assert.strictEqual(del.data.chatId, chat._id.toString());

    assert.strictEqual(await Chat.findById(chat._id), null);
    assert.strictEqual(await Message.countDocuments({ chatId: chat._id }), 0);
    assert.strictEqual(await UploadedFile.countDocuments({ chatId: chat._id }), 0);
    assert.strictEqual(await FileChunk.countDocuments({ chatId: chat._id }), 0);
  });

  it('connectDB fails fast in production without MONGODB_URI/MONGO_URI', async () => {
    const saved = { ...process.env };
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.MONGO_URI;
      delete process.env.MONGODB_URI;
      await assert.rejects(() => connectDB(), /Refusing to default to localhost in production/);
    } finally {
      process.env.NODE_ENV = saved.NODE_ENV;
      process.env.MONGODB_URI = saved.MONGODB_URI;
    }
  });

  it('every :id / :chatId / :fileId route rejects malformed ObjectIds with 400', async () => {
    const validChat = await Chat.create({ userId: testUser._id });
    const requests = [
      ['GET', '/chats/not-an-id'],
      ['PATCH', '/chats/not-an-id'],
      ['DELETE', '/chats/not-an-id'],
      ['POST', '/chats/not-an-id/duplicate'],
      ['GET', '/chats/not-an-id/files'],
      ['POST', '/chats/not-an-id/files'],
      ['DELETE', '/chats/not-an-id/files/also-bad'],
      ['DELETE', `/chats/${validChat._id}/files/also-bad`],
      ['GET', '/chats/%7B%22%24gt%22%3A%22%22%7D'],
    ];
    for (const [method, path] of requests) {
      const res = await jsonRequest(`${baseUrl}${path}`, {
        method,
        token: userToken,
        body: method === 'PATCH' ? { title: 'x' } : undefined,
      });
      assert.strictEqual(res.status, 400, `${method} ${path} should be 400`);
      assert.match(res.data.error, /Invalid (chat|file) ID format/);
    }
  });

  it("chat routes enforce ownership (404 for another user's chat)", async () => {
    const { token: otherToken } = await createUserWithToken();
    const chat = await Chat.create({ userId: testUser._id, title: 'Private' });
    for (const [method, path] of [
      ['GET', `/chats/${chat._id}`],
      ['PATCH', `/chats/${chat._id}`],
      ['DELETE', `/chats/${chat._id}`],
      ['POST', `/chats/${chat._id}/duplicate`],
      ['GET', `/chats/${chat._id}/files`],
    ]) {
      const res = await jsonRequest(`${baseUrl}${path}`, {
        method,
        token: otherToken,
        body: method === 'PATCH' ? { title: 'hijack' } : undefined,
      });
      assert.strictEqual(res.status, 404, `${method} ${path} should be 404 for non-owner`);
    }
    assert.strictEqual((await Chat.findById(chat._id)).title, 'Private');
  });

  it('PATCH /api/chats/:id validates types and lengths', async () => {
    const chat = await Chat.create({ userId: testUser._id });
    const url = `${baseUrl}/chats/${chat._id}`;
    const bad = [
      { title: 'x'.repeat(101) },
      { title: 123 },
      { rawPrompt: 'x'.repeat(10001) },
      { projectId: 'p'.repeat(101) },
      { projectId: { $ne: null } },
      { isArchived: 'yes' },
    ];
    for (const body of bad) {
      const res = await jsonRequest(url, { method: 'PATCH', token: userToken, body });
      assert.strictEqual(res.status, 400, `${JSON.stringify(body).slice(0, 60)} should be 400`);
    }

    const ok = await jsonRequest(url, {
      method: 'PATCH',
      token: userToken,
      body: { title: ' Renamed ', projectId: 'proj-1', isArchived: true, rawPrompt: 'hi' },
    });
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(ok.data.chat.title, 'Renamed');
    assert.strictEqual(ok.data.chat.projectId, 'proj-1');
    assert.strictEqual(ok.data.chat.isArchived, true);
  });

  it('PATCH runs schema validators (runValidators: true)', async () => {
    const chat = await Chat.create({ userId: testUser._id });
    await assert.rejects(
      () =>
        Chat.findOneAndUpdate(
          { _id: chat._id },
          { $set: { rawPrompt: 'x'.repeat(10001) } },
          { new: true, runValidators: true }
        ),
      /Prompt cannot exceed/
    );
  });

  it('500 responses do not leak internal error messages', async () => {
    const originalFind = Chat.find;
    Chat.find = () => {
      throw new Error('SECRET-INTERNAL-DETAIL mongodb://user:pass@host');
    };
    try {
      const res = await jsonRequest(`${baseUrl}/chats`, { token: userToken });
      assert.strictEqual(res.status, 500);
      assert.doesNotMatch(JSON.stringify(res.data), /SECRET-INTERNAL-DETAIL|mongodb:\/\//);
    } finally {
      Chat.find = originalFind;
    }
  });

  it('unknown routes return a generic 404 that does not echo the URL', async () => {
    const res = await jsonRequest(`${baseUrl}/nope/<script>`);
    assert.strictEqual(res.status, 404);
    assert.doesNotMatch(res.data.error, /script/);
  });

  it('searchFileChunks returns [] early when the chat has no chunks', async () => {
    const results = await searchFileChunks({ chatId: new mongoose.Types.ObjectId(), query: 'quantum' });
    assert.deepStrictEqual(results, []);
  });

  it('searchFileChunks caps the chunk query at 500', async () => {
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
      await searchFileChunks({ chatId: new mongoose.Types.ObjectId(), query: 'test query' });
    } finally {
      FileChunk.find = originalFind;
    }
    assert.strictEqual(capturedLimit, 500);
  });
});
