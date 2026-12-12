import { z } from 'zod';
import Chat, { PLACEHOLDER_TITLES } from '../models/Chat.js';
import Message from '../models/Message.js';
import UploadedFile from '../models/UploadedFile.js';
import { runAgentTurn as defaultRunAgentTurn, AgentStepLimitError } from '../agent/index.js';
import { loadHistory } from '../agent/history.js';
import { TimeoutError } from '../agent/abort.js';
import { resolveUserIdFromToken } from '../middleware/auth.js';
import { getLimits, MAX_MESSAGE_CHARS } from '../config/limits.js';
import { isValidObjectId } from '../utils/http.js';
import { consumeDailyQuota } from '../services/usageService.js';
import { TurnManager } from '../services/turnManager.js';

const objectId = z.string().refine(isValidObjectId, 'Invalid chat ID');

const messageSendSchema = z.object({
  chatId: objectId,
  content: z
    .string()
    .trim()
    .min(1, 'Message content cannot be empty')
    .max(MAX_MESSAGE_CHARS, `Message content cannot exceed ${MAX_MESSAGE_CHARS} characters`),
  clientId: z.string().max(100).optional(),
});

const messageCancelSchema = z.object({ chatId: objectId });

/**
 * Fixed-window per-key counter. Kept in memory: it only needs to survive the life of
 * this process (a restart resets it, which is acceptable for a burst throttle).
 */
export const createThrottle = ({ windowMs, max, now = () => Date.now() }) => {
  const hits = new Map();
  const sweep = setInterval(() => {
    const t = now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= t) hits.delete(key);
    }
  }, Math.max(windowMs, 1000));
  sweep.unref?.();

  return {
    /** @returns {boolean} true when allowed */
    take(key) {
      if (!max) return true;
      const t = now();
      const entry = hits.get(key);
      if (!entry || entry.resetAt <= t) {
        hits.set(key, { count: 1, resetAt: t + windowMs });
        return true;
      }
      if (entry.count >= max) return false;
      entry.count += 1;
      return true;
    },
    stop() {
      clearInterval(sweep);
      hits.clear();
    },
  };
};

const autoTitleFrom = (content) => {
  const firstLine = content.split('\n').find((l) => l.trim()) || content;
  const clean = firstLine.replace(/\s+/g, ' ').trim();
  return clean.length > 60 ? `${clean.slice(0, 57).trimEnd()}...` : clean;
};

/**
 * Configure Socket.IO authentication and real-time chat event handlers.
 *
 * Protocol (SRS §5.3):
 *   C→S message:send {chatId, content, clientId?}   C→S message:cancel {chatId}
 *   S→C message:received {chatId, message, clientId?}
 *   S→C agent:status {chatId, turnId, phase, detail?}
 *   S→C agent:token {chatId, turnId, delta}
 *   S→C message:response {chatId, turnId, message}
 *   S→C agent:error {chatId, turnId?, code, message}
 *   S→C chat:updated {chat}
 *
 * @param {import('socket.io').Server} io
 * @param {{ runAgentTurn?: Function, turns?: TurnManager }} [deps]
 */
export const setupSocketIO = (io, deps = {}) => {
  const runAgentTurn = deps.runAgentTurn || defaultRunAgentTurn;
  const turns = deps.turns || new TurnManager();
  const limits = getLimits();
  const throttle = createThrottle({
    windowMs: limits.socketMessageWindowMs,
    max: limits.socketMessageMax,
  });

  // Socket.IO JWT Authentication Middleware
  io.use(async (socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const headerValue = socket.handshake.headers?.authorization;
      const token =
        typeof authToken === 'string'
          ? authToken
          : typeof headerValue === 'string' && headerValue.startsWith('Bearer ')
            ? headerValue.slice('Bearer '.length)
            : null;

      if (!token) {
        return next(new Error('Authentication error: Missing token'));
      }

      const userId = await resolveUserIdFromToken(token);
      if (!userId) {
        return next(new Error('Authentication error: Invalid or expired token'));
      }
      socket.userId = userId;
      return next();
    } catch (err) {
      console.error('[Socket Auth Error]:', err);
      return next(new Error('Authentication error: Server error'));
    }
  });

  io.on('connection', (socket) => {
    const userRoom = `user:${socket.userId}`;
    socket.join(userRoom);
    console.log(`[Socket.IO]: User authenticated (${socket.userId}) joined room ${userRoom}`);

    const sendError = (chatId, code, message, { turnId, toRoom = false } = {}) => {
      const payload = {
        chatId: typeof chatId === 'string' && isValidObjectId(chatId) ? chatId : null,
        ...(turnId ? { turnId } : {}),
        code,
        message,
        error: message, // alias kept for clients written against the Phase 2 payload
      };
      (toRoom ? io.to(userRoom) : socket).emit('agent:error', payload);
    };

    socket.on('message:send', async (payload) => {
      const rawChatId = payload && typeof payload === 'object' ? payload.chatId : undefined;
      let turn = null;
      try {
        const parsed = messageSendSchema.safeParse(payload);
        if (!parsed.success) {
          return sendError(rawChatId, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message || 'Invalid message payload');
        }
        const { chatId, content, clientId } = parsed.data;

        if (!throttle.take(socket.userId)) {
          return sendError(chatId, 'RATE_LIMITED', 'You are sending messages too quickly. Please wait a moment.');
        }

        const chat = await Chat.findOne({ _id: chatId, userId: socket.userId });
        if (!chat) {
          return sendError(chatId, 'NOT_FOUND', 'Chat not found or access denied');
        }

        turn = turns.begin({ chatId, userId: socket.userId, socketId: socket.id });
        if (!turn) {
          return sendError(
            chatId,
            'TURN_IN_PROGRESS',
            'Delvo is still answering in this chat. Wait for it to finish or stop it first.'
          );
        }
        const { turnId, signal } = turn;

        if (!(await consumeDailyQuota(socket.userId, 'message'))) {
          return sendError(chatId, 'DAILY_LIMIT', 'Daily message limit reached. Please try again tomorrow.');
        }

        // History is read before the new message is stored, so it never contains it.
        const [history, hasDocs] = await Promise.all([
          loadHistory(chat._id),
          UploadedFile.exists({ chatId: chat._id, status: 'ready' }),
        ]);

        const userMessage = await Message.create({ chatId: chat._id, role: 'user', content });
        io.to(userRoom).emit('message:received', { chatId, message: userMessage, ...(clientId ? { clientId } : {}) });

        // Auto-title on the first message (AGT-13). The filter makes it a no-op once titled.
        if (PLACEHOLDER_TITLES.includes(chat.title)) {
          const titled = await Chat.findOneAndUpdate(
            { _id: chat._id, title: { $in: PLACEHOLDER_TITLES } },
            { $set: { title: autoTitleFrom(content) } },
            { new: true }
          );
          if (titled) io.to(userRoom).emit('chat:updated', { chat: titled });
        }

        const emitStatus = (phase, detail) =>
          io.to(userRoom).emit('agent:status', { chatId, turnId, phase, ...(detail ? { detail: String(detail).slice(0, 200) } : {}) });
        const emitToken = (delta) => io.to(userRoom).emit('agent:token', { chatId, turnId, delta });

        const result = await runAgentTurn({
          input: content,
          history,
          chatId: chat._id,
          hasDocs: Boolean(hasDocs),
          signal,
          onToken: emitToken,
          onStatus: emitStatus,
        });

        if (turn.reason() === 'chat_deleted' || !(await Chat.exists({ _id: chat._id }))) {
          return; // the chat is gone: store nothing (AGT-11)
        }
        if (result.stopped && !result.content.trim()) {
          io.to(userRoom).emit('message:response', { chatId, turnId, message: null, stopped: true });
          return;
        }

        const assistantMessage = await Message.create({
          chatId: chat._id,
          role: 'assistant',
          content: result.content,
          sources: result.sources,
          usedWebSearch: result.usedWebSearch,
          usedDocs: result.usedDocs,
          usedSearch: result.usedWebSearch || result.usedDocs,
          stopped: result.stopped,
        });
        await Chat.updateOne({ _id: chat._id }, { $set: { updatedAt: new Date() } });

        io.to(userRoom).emit('message:response', { chatId, turnId, message: assistantMessage });
        console.log(
          `[Socket.IO]: Turn ${turnId} for chat ${chatId} ${result.stopped ? 'stopped' : 'done'} ` +
            `(web: ${result.usedWebSearch}, docs: ${result.usedDocs}, sources: ${result.sources.length})`
        );
      } catch (error) {
        if (turn?.reason() === 'chat_deleted') return;
        console.error('[Socket.IO message:send Error]:', error);
        const isTimeout = error instanceof TimeoutError || error?.name === 'TimeoutError';
        const message = isTimeout
          ? 'The AI model took too long to respond. Please try again.'
          : error instanceof AgentStepLimitError
            ? 'Delvo could not finish this answer. Please try rephrasing your question.'
            : 'Failed to process message with AI agent';
        sendError(rawChatId, isTimeout ? 'AGENT_TIMEOUT' : 'AGENT_FAILED', message, {
          turnId: turn?.turnId,
          toRoom: true,
        });
      } finally {
        turn?.release();
      }
    });

    socket.on('message:cancel', (payload) => {
      const parsed = messageCancelSchema.safeParse(payload);
      if (!parsed.success) {
        return sendError(payload?.chatId, 'INVALID_PAYLOAD', 'Invalid cancel payload');
      }
      const aborted = turns.cancel(parsed.data.chatId, socket.userId, 'user');
      if (aborted) console.log(`[Socket.IO]: Turn in chat ${parsed.data.chatId} stopped by user`);
    });

    socket.on('disconnect', () => {
      const aborted = turns.cancelForSocket(socket.id);
      console.log(
        `[Socket.IO]: User disconnected (${socket.userId})${aborted ? `, aborted ${aborted} running turn(s)` : ''}`
      );
    });
  });

  return { throttle, turns };
};

export default setupSocketIO;
