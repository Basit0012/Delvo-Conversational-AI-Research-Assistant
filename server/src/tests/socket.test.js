import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import jwt from 'jsonwebtoken';
import { io as ClientIO } from 'socket.io-client';
import {
  startTestDb,
  stopTestDb,
  startTestServer,
  createUserWithToken,
} from './helpers/testEnv.js';
import { getJwtSecret } from '../config/jwt.js';
import { createThrottle } from '../socket/index.js';
import User from '../models/User.js';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';

const unhandled = [];
const onUnhandled = (reason) => unhandled.push(reason);

const connect = (origin, token) =>
  new Promise((resolve, reject) => {
    const socket = ClientIO(origin, {
      auth: token === undefined ? {} : { token },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => {
      socket.close();
      reject(err);
    });
  });

const waitFor = (socket, event, timeoutMs = 5000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for "${event}"`)), timeoutMs);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

/** Emit a message:send and resolve with whichever of response/error comes first. */
const send = async (socket, payload) => {
  const outcome = Promise.race([
    waitFor(socket, 'message:response').then((data) => ({ type: 'response', data })),
    waitFor(socket, 'agent:error').then((data) => ({ type: 'error', data })),
  ]);
  if (payload === undefined) socket.emit('message:send');
  else socket.emit('message:send', payload);
  const result = await outcome;
  socket.removeAllListeners('message:response');
  socket.removeAllListeners('agent:error');
  return result;
};

describe('Socket.IO hardening', () => {
  let srv;
  const sockets = [];

  before(async () => {
    process.on('unhandledRejection', onUnhandled);
    process.env.SOCKET_MESSAGE_RATE_MAX = '3';
    process.env.SOCKET_MESSAGE_RATE_WINDOW_MS = '60000';
    process.env.DAILY_MESSAGE_CAP = '0';
    await startTestDb();
    srv = await startTestServer();
  });

  after(async () => {
    for (const s of sockets) s.close();
    await srv?.close();
    await stopTestDb();
    process.off('unhandledRejection', onUnhandled);
  });

  const connectUser = async () => {
    const { user, token } = await createUserWithToken();
    const socket = await connect(srv.origin, token);
    sockets.push(socket);
    const chat = await Chat.create({ userId: user._id });
    return { user, token, socket, chat };
  };

  it('handshake rejects missing, invalid, wrong-algorithm and orphaned tokens', async () => {
    await assert.rejects(() => connect(srv.origin), /Missing token/);
    await assert.rejects(() => connect(srv.origin, 'garbage'), /Invalid or expired token/);
    await assert.rejects(() => connect(srv.origin, { not: 'a string' }), /Missing token/);

    const { user, token } = await createUserWithToken();
    const hs512 = jwt.sign({ userId: String(user._id) }, getJwtSecret(), { algorithm: 'HS512' });
    await assert.rejects(() => connect(srv.origin, hs512), /Invalid or expired token/);

    const ok = await connect(srv.origin, token);
    ok.close();

    await User.deleteOne({ _id: user._id });
    await assert.rejects(() => connect(srv.origin, token), /Invalid or expired token/);
  });

  it('null, missing and malformed payloads get agent:error and do not crash the server', async () => {
    const { socket, chat } = await connectUser();
    const badPayloads = [
      undefined,
      null,
      'just a string',
      42,
      [],
      {},
      { chatId: null, content: null },
      { chatId: 123, content: 'hi' },
      { chatId: 'not-an-object-id', content: 'hi' },
      { chatId: String(chat._id), content: 42 },
      { chatId: String(chat._id), content: '   ' },
      { chatId: String(chat._id), content: 'x'.repeat(8001) },
      { chatId: { $ne: null }, content: 'hi' },
    ];

    for (const payload of badPayloads) {
      const result = await send(socket, payload);
      assert.strictEqual(result.type, 'error', `payload ${JSON.stringify(payload)?.slice(0, 50)}`);
      assert.ok(typeof result.data.error === 'string' && result.data.error.length > 0);
      assert.ok('chatId' in result.data);
    }

    // The chatId is echoed back when it is a valid id, so the client can route the error
    const tooLong = await send(socket, { chatId: String(chat._id), content: 'x'.repeat(8001) });
    assert.strictEqual(tooLong.data.chatId, String(chat._id));
    assert.match(tooLong.data.error, /8000/);

    assert.strictEqual(await Message.countDocuments({ chatId: chat._id }), 0);

    // Server is still alive and processes a valid message afterwards
    const good = await send(socket, { chatId: String(chat._id), content: '  hello  ' });
    assert.strictEqual(good.type, 'response');
    assert.strictEqual(good.data.message.content, 'Echo: hello');
    assert.strictEqual(unhandled.length, 0, `unhandled rejections: ${unhandled.join(', ')}`);
  });

  it("rejects messages to another user's chat", async () => {
    const owner = await connectUser();
    const intruder = await connectUser();

    const result = await send(intruder.socket, { chatId: String(owner.chat._id), content: 'let me in' });
    assert.strictEqual(result.type, 'error');
    assert.match(result.data.error, /not found or access denied/);
    assert.strictEqual(await Message.countDocuments({ chatId: owner.chat._id }), 0);
  });

  it('throttles message:send per user', async () => {
    const a = await connectUser();
    const b = await connectUser();

    for (let i = 0; i < 3; i++) {
      const res = await send(a.socket, { chatId: String(a.chat._id), content: `msg ${i}` });
      assert.strictEqual(res.type, 'response');
    }
    const throttled = await send(a.socket, { chatId: String(a.chat._id), content: 'one too many' });
    assert.strictEqual(throttled.type, 'error');
    assert.match(throttled.data.error, /too quickly/);
    assert.strictEqual(throttled.data.chatId, String(a.chat._id));

    // Another user is not affected
    const other = await send(b.socket, { chatId: String(b.chat._id), content: 'hi' });
    assert.strictEqual(other.type, 'response');
  });

  it('agent failures are reported with a generic error, not the internal message', async () => {
    const failing = await startTestServer({
      runAgentTurn: async () => {
        throw new Error('SECRET upstream failure detail');
      },
    });
    try {
      const { user, token } = await createUserWithToken();
      const chat = await Chat.create({ userId: user._id });
      const socket = await connect(failing.origin, token);
      sockets.push(socket);
      const res = await send(socket, { chatId: String(chat._id), content: 'hello' });
      assert.strictEqual(res.type, 'error');
      assert.strictEqual(res.data.chatId, String(chat._id));
      assert.doesNotMatch(res.data.error, /SECRET/);
    } finally {
      await failing.close();
    }
  });

  it('createThrottle resets after the window', () => {
    let now = 0;
    const throttle = createThrottle({ windowMs: 1000, max: 2, now: () => now });
    try {
      assert.strictEqual(throttle.take('u'), true);
      assert.strictEqual(throttle.take('u'), true);
      assert.strictEqual(throttle.take('u'), false);
      now = 1001;
      assert.strictEqual(throttle.take('u'), true);
    } finally {
      throttle.stop();
    }
  });
});
