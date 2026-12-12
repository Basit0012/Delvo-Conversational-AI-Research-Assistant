import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import { io as ClientIO } from 'socket.io-client';
import {
  startTestDb,
  stopTestDb,
  startTestServer,
  createUserWithToken,
  jsonRequest,
  fakeEmbeddingsClient,
  fakeVector,
} from './helpers/testEnv.js';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import UploadedFile from '../models/UploadedFile.js';
import FileChunk from '../models/FileChunk.js';
import { setEmbeddingsClient, searchFileChunks } from '../services/embeddingService.js';
import { recoverInterrupted } from '../services/ingestionQueue.js';

const connect = (origin, token) =>
  new Promise((resolve, reject) => {
    const socket = ClientIO(origin, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });

const waitFor = (socket, event, predicate = () => true, timeoutMs = 5000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for "${event}"`)), timeoutMs);
    const handler = (data) => {
      if (!predicate(data)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(data);
    };
    socket.on(event, handler);
  });

/** Embeddings that wait until released, to hold ingestion mid-way. */
const gatedEmbeddings = () => {
  let release;
  const gate = new Promise((r) => (release = r));
  return {
    release: () => release(),
    client: {
      embedQuery: async (t) => fakeVector(t),
      embedDocuments: async (texts) => {
        await gate;
        return texts.map(fakeVector);
      },
    },
  };
};

const insertChunks = (chatId, fileId, count, vec = () => fakeVector('x')) =>
  FileChunk.insertMany(
    Array.from({ length: count }, (_, i) => ({
      chatId,
      fileId,
      text: `chunk ${i}`,
      embedding: vec(i),
      chunkIndex: i,
      metadata: { fileName: 'f.txt' },
    }))
  );

describe('Documents v2: background ingestion and vector search', () => {
  let srv;
  const sockets = [];

  before(async () => {
    process.env.UPLOAD_RATE_LIMIT_MAX = '0';
    process.env.DAILY_UPLOAD_CAP = '0';
    process.env.MAX_FILES_PER_CHAT = '3';
    setEmbeddingsClient(fakeEmbeddingsClient);
    await startTestDb();
    srv = await startTestServer();
  });

  afterEach(() => {
    setEmbeddingsClient(fakeEmbeddingsClient);
    delete process.env.VECTOR_SEARCH;
    delete process.env.MAX_CHUNKS_PER_CHAT;
    delete process.env.MAX_CHUNKS_PER_USER;
  });

  after(async () => {
    setEmbeddingsClient(null);
    for (const s of sockets) s.close();
    await srv?.close();
    await stopTestDb();
  });

  const setup = async () => {
    const { user, token } = await createUserWithToken();
    const chat = await Chat.create({ userId: user._id });
    const socket = await connect(srv.origin, token);
    sockets.push(socket);
    const upload = (content, name = 'notes.txt') => {
      const form = new FormData();
      form.append('file', new Blob([content]), name);
      return fetch(`${srv.baseUrl}/chats/${chat._id}/files`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
    };
    return { user, token, chat, chatId: String(chat._id), socket, upload };
  };

  it('upload returns 202 and pushes file:status ready (RAG-02)', async () => {
    const { socket, upload } = await setup();
    const res = await upload('Transformer attention explained in detail.');
    assert.strictEqual(res.status, 202);
    const { file } = await res.json();
    assert.strictEqual(file.status, 'processing');

    const status = await waitFor(socket, 'file:status', (d) => d.fileId === file._id);
    assert.deepStrictEqual(
      { status: status.status, chunkCount: status.chunkCount, chatId: status.chatId },
      { status: 'ready', chunkCount: 1, chatId: file.chatId }
    );
  });

  it('pushes file:status failed with a user-facing reason', async () => {
    const { socket, upload } = await setup();
    const res = await upload('   \n  ', 'blank.txt');
    const { file } = await res.json();
    const status = await waitFor(socket, 'file:status', (d) => d.fileId === file._id);
    assert.strictEqual(status.status, 'failed');
    assert.match(status.error, /empty/);
  });

  it('deleting a file mid-ingestion cancels it and leaves no chunks (FR-RAG-06)', async () => {
    const gated = gatedEmbeddings();
    setEmbeddingsClient(gated.client);
    const { token, chatId, socket, upload } = await setup();
    const statuses = [];
    socket.on('file:status', (d) => statuses.push(d));

    const { file } = await (await upload('Some text to embed.')).json();
    await new Promise((r) => setTimeout(r, 50)); // let it reach the embedding step
    const del = await jsonRequest(`${srv.baseUrl}/chats/${chatId}/files/${file._id}`, { method: 'DELETE', token });
    assert.strictEqual(del.status, 200);
    gated.release();
    await srv.ingestion.onIdle();

    assert.strictEqual(await FileChunk.countDocuments({ fileId: file._id }), 0);
    assert.strictEqual(await UploadedFile.countDocuments({ _id: file._id }), 0);
    assert.deepStrictEqual(statuses, [], 'a deleted file reports nothing');
  });

  it('deleting a chat mid-ingestion leaves no orphan chunks', async () => {
    const gated = gatedEmbeddings();
    setEmbeddingsClient(gated.client);
    const { token, chatId, upload } = await setup();
    await upload('Some text to embed.');
    await new Promise((r) => setTimeout(r, 50));
    assert.strictEqual((await jsonRequest(`${srv.baseUrl}/chats/${chatId}`, { method: 'DELETE', token })).status, 200);
    gated.release();
    await srv.ingestion.onIdle();
    assert.strictEqual(await FileChunk.countDocuments({ chatId }), 0);
    assert.strictEqual(await UploadedFile.countDocuments({ chatId }), 0);
  });

  it('enforces files per chat (FR-RAG-04)', async () => {
    const { upload } = await setup();
    for (let i = 0; i < 3; i++) {
      assert.strictEqual((await upload(`file ${i}`, `f${i}.txt`)).status, 202);
    }
    const fourth = await upload('one too many', 'f4.txt');
    assert.strictEqual(fourth.status, 409);
    assert.match((await fourth.json()).error, /at most 3 files/);
    await srv.ingestion.onIdle();
  });

  it('enforces the per-user chunk budget at ingestion', async () => {
    process.env.MAX_CHUNKS_PER_USER = '1';
    const { socket, upload } = await setup();
    const first = await (await upload('first doc')).json();
    await waitFor(socket, 'file:status', (d) => d.fileId === first.file._id);
    const second = await (await upload('second doc', 'two.txt')).json();
    const status = await waitFor(socket, 'file:status', (d) => d.fileId === second.file._id);
    assert.strictEqual(status.status, 'failed');
    assert.match(status.error, /storage limit/);
  });

  it('in-process search covers chunks in a deterministic order, bounded by MAX_CHUNKS_PER_CHAT (RAG-01)', async () => {
    const chatId = new mongoose.Types.ObjectId();
    const fileId = new mongoose.Types.ObjectId();
    // Best match is the LAST chunk inserted: an unsorted 500-cap used to miss chunks like it.
    await insertChunks(chatId, fileId, 30, (i) => (i === 29 ? fakeVector('profit margin') : fakeVector('other')));
    const results = await searchFileChunks({ chatId, query: 'profit margin', topK: 2 });
    assert.strictEqual(results[0].chunkIndex, 29);
    assert.strictEqual(results[0].text, 'chunk 29');

    process.env.MAX_CHUNKS_PER_CHAT = '10';
    const capped = await searchFileChunks({ chatId, query: 'profit margin', topK: 2, minScore: -1 });
    assert.ok(capped.every((r) => r.chunkIndex < 10), 'only the first MAX_CHUNKS_PER_CHAT chunks, in order');
  });

  it('ingestion refuses to exceed MAX_CHUNKS_PER_CHAT in the in-process mode', async () => {
    process.env.MAX_CHUNKS_PER_CHAT = '1';
    const { chat, socket, upload } = await setup();
    await insertChunks(chat._id, new mongoose.Types.ObjectId(), 1);
    const { file } = await (await upload('another doc')).json();
    const status = await waitFor(socket, 'file:status', (d) => d.fileId === file._id);
    assert.strictEqual(status.status, 'failed');
    assert.match(status.error, /as much document text as it can search/);
  });

  it('VECTOR_SEARCH=atlas uses $vectorSearch filtered by chatId', async () => {
    process.env.VECTOR_SEARCH = 'atlas';
    process.env.ATLAS_VECTOR_INDEX = 'my_index';
    const chatId = new mongoose.Types.ObjectId();
    await insertChunks(chatId, new mongoose.Types.ObjectId(), 1);

    const originalAggregate = FileChunk.aggregate;
    let pipeline = null;
    FileChunk.aggregate = async (p) => {
      pipeline = p;
      return [
        { _id: new mongoose.Types.ObjectId(), fileId: new mongoose.Types.ObjectId(), text: 't', chunkIndex: 0, metadata: { fileName: 'a.pdf', pageNumber: 3 }, score: 0.9 },
        { _id: new mongoose.Types.ObjectId(), fileId: new mongoose.Types.ObjectId(), text: 'low', chunkIndex: 1, metadata: {}, score: 0.1 },
      ];
    };
    try {
      const results = await searchFileChunks({ chatId, query: 'q', topK: 4, minScore: 0.35 });
      const stage = pipeline[0].$vectorSearch;
      assert.strictEqual(stage.index, 'my_index');
      assert.strictEqual(stage.path, 'embedding');
      assert.strictEqual(String(stage.filter.chatId.$eq), String(chatId));
      assert.strictEqual(stage.limit, 4);
      assert.strictEqual(results.length, 1);
      assert.strictEqual(results[0].page, 3);
    } finally {
      FileChunk.aggregate = originalAggregate;
      delete process.env.ATLAS_VECTOR_INDEX;
    }
  });

  it('duplicating a chat copies its messages, ready files and chunks (RAG-03)', async () => {
    const { token, chat, chatId, socket, upload } = await setup();
    await Message.create({ chatId, role: 'user', content: 'hello' });
    const { file } = await (await upload('Transformer attention content.')).json();
    await waitFor(socket, 'file:status', (d) => d.fileId === file._id);

    const dup = await jsonRequest(`${srv.baseUrl}/chats/${chatId}/duplicate`, { method: 'POST', token });
    assert.strictEqual(dup.status, 201);
    const newId = dup.data.chat._id;
    assert.notStrictEqual(newId, chatId);
    assert.strictEqual(await Message.countDocuments({ chatId: newId }), 1);
    const files = await UploadedFile.find({ chatId: newId }).lean();
    assert.strictEqual(files.length, 1);
    assert.notStrictEqual(String(files[0]._id), file._id);
    assert.strictEqual(await FileChunk.countDocuments({ chatId: newId, fileId: files[0]._id }), 1);

    // The copy is searchable on its own; the original is untouched
    const hits = await searchFileChunks({ chatId: newId, query: 'transformer attention' });
    assert.strictEqual(hits.length, 1);
    assert.strictEqual(await FileChunk.countDocuments({ chatId: chat._id }), 1);
  });

  it('files left in processing by a crash are marked failed at startup', async () => {
    const { user, chat } = await setup();
    const stuck = await UploadedFile.create({
      chatId: chat._id,
      userId: user._id,
      fileName: 'stuck.pdf',
      mimeType: 'application/pdf',
      status: 'processing',
    });
    assert.ok((await recoverInterrupted()) >= 1);
    const after = await UploadedFile.findById(stuck._id).lean();
    assert.strictEqual(after.status, 'failed');
    assert.match(after.errorMessage, /interrupted/);
  });
});
