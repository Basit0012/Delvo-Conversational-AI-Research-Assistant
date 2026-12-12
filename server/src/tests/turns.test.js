import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { io as ClientIO } from 'socket.io-client';
import {
  startTestDb,
  stopTestDb,
  startTestServer,
  createUserWithToken,
  jsonRequest,
} from './helpers/testEnv.js';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';

const connect = (origin, token) =>
  new Promise((resolve, reject) => {
    const socket = ClientIO(origin, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });

const waitFor = (socket, event, predicate = () => true, timeoutMs = 5000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, timeoutMs);
    const handler = (data) => {
      if (!predicate(data)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(data);
    };
    socket.on(event, handler);
  });

const record = (socket) => {
  const events = [];
  socket.onAny((event, data) => events.push([event, data]));
  return events;
};

/**
 * A controllable agent: each call waits until `release()` or abort, streaming a token first.
 * Records the arguments it was called with.
 */
const createGatedAgent = () => {
  const calls = [];
  let gates = [];
  const runAgentTurn = async (args) => {
    calls.push(args);
    args.onStatus('thinking');
    args.onStatus('searching_web', 'some query');
    args.onToken('Partial ');
    args.onToken('answer ');
    await new Promise((resolve) => {
      gates.push(resolve);
      args.signal?.addEventListener('abort', resolve, { once: true });
    });
    if (args.signal?.aborted) {
      return { content: 'Partial answer ', sources: [], usedWebSearch: true, usedDocs: false, stopped: true };
    }
    args.onToken('done [1].');
    return {
      content: 'Partial answer done [1].',
      sources: [{ n: 1, kind: 'web', title: 'Src', url: 'https://src.example', snippet: 's' }],
      usedWebSearch: true,
      usedDocs: false,
      stopped: false,
    };
  };
  return {
    runAgentTurn,
    calls,
    release: () => {
      const g = gates;
      gates = [];
      g.forEach((resolve) => resolve());
    },
  };
};

describe('Agent turns over Socket.IO (SRS §5.3)', () => {
  let srv;
  let agent;
  const sockets = [];

  before(async () => {
    process.env.SOCKET_MESSAGE_RATE_MAX = '0';
    process.env.DAILY_MESSAGE_CAP = '0';
    await startTestDb();
    agent = createGatedAgent();
    srv = await startTestServer({ runAgentTurn: agent.runAgentTurn });
  });

  after(async () => {
    agent.release();
    for (const s of sockets) s.close();
    await srv?.close();
    await stopTestDb();
  });

  const setup = async (title = 'New Research Chat') => {
    const { user, token } = await createUserWithToken();
    const socket = await connect(srv.origin, token);
    sockets.push(socket);
    const chat = await Chat.create({ userId: user._id, title });
    return { user, token, socket, chat, chatId: String(chat._id) };
  };

  it('streams status and tokens, then sends the persisted answer with sources', async () => {
    const { socket, chatId } = await setup();
    const events = record(socket);

    const received = waitFor(socket, 'message:received');
    socket.emit('message:send', { chatId, content: 'What is new?', clientId: 'c-1' });
    const rec = await received;
    assert.strictEqual(rec.chatId, chatId);
    assert.strictEqual(rec.clientId, 'c-1');
    assert.strictEqual(rec.message.content, 'What is new?');

    await waitFor(socket, 'agent:token', (d) => d.delta === 'answer ');
    const response = waitFor(socket, 'message:response');
    agent.release();
    const res = await response;

    assert.strictEqual(res.chatId, chatId);
    assert.ok(res.turnId);
    assert.strictEqual(res.message.content, 'Partial answer done [1].');
    assert.strictEqual(res.message.usedWebSearch, true);
    assert.strictEqual(res.message.usedDocs, false);
    assert.strictEqual(res.message.stopped, false);
    assert.deepStrictEqual(
      res.message.sources.map((s) => [s.n, s.kind, s.url]),
      [[1, 'web', 'https://src.example']]
    );

    const statuses = events.filter(([e]) => e === 'agent:status').map(([, d]) => d);
    assert.deepStrictEqual(statuses.map((s) => s.phase), ['thinking', 'searching_web']);
    assert.strictEqual(statuses[1].detail, 'some query');
    assert.ok(statuses.every((s) => s.turnId === res.turnId && s.chatId === chatId));
    const tokens = events.filter(([e]) => e === 'agent:token').map(([, d]) => d);
    assert.deepStrictEqual(tokens.map((t) => t.delta), ['Partial ', 'answer ', 'done [1].']);
    assert.ok(!events.some(([e]) => e === 'agent:thinking' || e === 'error'), 'retired events are not sent');

    assert.strictEqual(await Message.countDocuments({ chatId }), 2);
  });

  it('auto-titles a chat from its first message and pushes chat:updated (AGT-13)', async () => {
    const { socket, chatId } = await setup('New Research Chat');
    const updated = waitFor(socket, 'chat:updated');
    socket.emit('message:send', { chatId, content: 'Compare\nlithium and sodium batteries' });
    const { chat } = await updated;
    assert.strictEqual(chat._id, chatId);
    assert.strictEqual(chat.title, 'Compare');
    const done = waitFor(socket, 'message:response');
    agent.release();
    await done;

    // A titled chat keeps its title
    const second = waitFor(socket, 'message:response');
    socket.emit('message:send', { chatId, content: 'and their costs?' });
    await waitFor(socket, 'agent:token');
    agent.release();
    await second;
    assert.strictEqual((await Chat.findById(chatId)).title, 'Compare');
  });

  it('passes history without the new message to the agent', async () => {
    const { socket, chatId } = await setup();
    await Message.create([
      { chatId, role: 'user', content: 'earlier question', createdAt: new Date(Date.now() - 2000) },
      { chatId, role: 'assistant', content: 'earlier answer [1].', createdAt: new Date(Date.now() - 1000) },
    ]);
    const before = agent.calls.length;
    const done = waitFor(socket, 'message:response');
    socket.emit('message:send', { chatId, content: 'follow-up' });
    await waitFor(socket, 'agent:token');
    agent.release();
    await done;

    const call = agent.calls[before];
    assert.strictEqual(call.input, 'follow-up');
    assert.deepStrictEqual(
      call.history.map((m) => m.content),
      ['earlier question', 'earlier answer.']
    );
    assert.strictEqual(call.hasDocs, false);
  });

  it('allows one turn per chat at a time; other chats run concurrently (AGT-10)', async () => {
    const a = await setup();
    const otherChat = await Chat.create({ userId: a.user._id });

    socket_send(a.socket, a.chatId, 'first');
    await waitFor(a.socket, 'agent:token', (d) => d.chatId === a.chatId);

    const rejected = waitFor(a.socket, 'agent:error', (d) => d.chatId === a.chatId);
    a.socket.emit('message:send', { chatId: a.chatId, content: 'second' });
    const err = await rejected;
    assert.strictEqual(err.code, 'TURN_IN_PROGRESS');
    assert.match(err.message, /still answering/);

    // A different chat is not blocked
    const otherToken = waitFor(a.socket, 'agent:token', (d) => d.chatId === String(otherChat._id));
    a.socket.emit('message:send', { chatId: String(otherChat._id), content: 'parallel' });
    await otherToken;

    const both = Promise.all([
      waitFor(a.socket, 'message:response', (d) => d.chatId === a.chatId),
      waitFor(a.socket, 'message:response', (d) => d.chatId === String(otherChat._id)),
    ]);
    agent.release();
    await both;

    // The rejected message was never stored
    const userMsgs = await Message.find({ chatId: a.chatId, role: 'user' }).lean();
    assert.deepStrictEqual(userMsgs.map((m) => m.content), ['first']);
  });

  it('message:cancel stops the turn and stores the partial answer as stopped (FR-AGENT-07)', async () => {
    const { socket, chatId } = await setup();
    socket_send(socket, chatId, 'long question');
    await waitFor(socket, 'agent:token', (d) => d.delta === 'answer ');

    const response = waitFor(socket, 'message:response');
    socket.emit('message:cancel', { chatId });
    const res = await response;
    assert.strictEqual(res.message.stopped, true);
    assert.strictEqual(res.message.content, 'Partial answer ');

    const signal = agent.calls[agent.calls.length - 1].signal;
    assert.strictEqual(signal.aborted, true);

    // The chat is free again
    const next = waitFor(socket, 'message:response');
    socket_send(socket, chatId, 'again');
    await waitFor(socket, 'agent:token');
    agent.release();
    assert.strictEqual((await next).message.stopped, false);
  });

  it("users cannot cancel another user's turn", async () => {
    const owner = await setup();
    const other = await setup();
    socket_send(owner.socket, owner.chatId, 'mine');
    await waitFor(owner.socket, 'agent:token');
    other.socket.emit('message:cancel', { chatId: owner.chatId });
    await new Promise((r) => setTimeout(r, 100));
    const signal = agent.calls[agent.calls.length - 1].signal;
    assert.strictEqual(signal.aborted, false);
    const done = waitFor(owner.socket, 'message:response');
    agent.release();
    await done;
  });

  it('disconnecting aborts the turn started from that socket', async () => {
    const { socket, chatId } = await setup();
    socket_send(socket, chatId, 'question');
    await waitFor(socket, 'agent:token');
    const call = agent.calls[agent.calls.length - 1];
    socket.close();
    await waitUntil(() => call.signal.aborted);
    // Partial answer is kept, marked stopped
    await waitUntil(async () => (await Message.countDocuments({ chatId, role: 'assistant' })) === 1);
    const saved = await Message.findOne({ chatId, role: 'assistant' }).lean();
    assert.strictEqual(saved.stopped, true);
  });

  it('deleting a chat mid-turn aborts it without errors or orphan messages (AGT-11)', async () => {
    const { socket, token, chatId } = await setup();
    const events = record(socket);
    socket_send(socket, chatId, 'question');
    await waitFor(socket, 'agent:token');
    const call = agent.calls[agent.calls.length - 1];

    const del = await jsonRequest(`${srv.baseUrl}/chats/${chatId}`, { method: 'DELETE', token });
    assert.strictEqual(del.status, 200);
    await waitUntil(() => call.signal.aborted);
    await new Promise((r) => setTimeout(r, 150));

    assert.strictEqual(await Message.countDocuments({ chatId }), 0);
    assert.ok(!events.some(([e]) => e === 'agent:error'), 'no error is reported for a deleted chat');
    assert.ok(!events.some(([e]) => e === 'message:response'));
  });

  it('agent errors carry code and message', async () => {
    const failing = await startTestServer({
      runAgentTurn: async () => {
        throw new Error('internal');
      },
    });
    try {
      const { user, token } = await createUserWithToken();
      const chat = await Chat.create({ userId: user._id });
      const socket = await connect(failing.origin, token);
      sockets.push(socket);
      const err = waitFor(socket, 'agent:error');
      socket.emit('message:send', { chatId: String(chat._id), content: 'hi' });
      const payload = await err;
      assert.strictEqual(payload.code, 'AGENT_FAILED');
      assert.strictEqual(payload.message, 'Failed to process message with AI agent');
      assert.ok(payload.turnId);
      assert.strictEqual(payload.chatId, String(chat._id));
    } finally {
      await failing.close();
    }
  });
});

function socket_send(socket, chatId, content) {
  socket.emit('message:send', { chatId, content });
}

async function waitUntil(check, timeoutMs = 3000) {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeoutMs) throw new Error('waitUntil timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
}
