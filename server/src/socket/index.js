import { z } from 'zod';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import { runAgent as defaultRunAgent } from '../agent/index.js';
import { resolveUserIdFromToken } from '../middleware/auth.js';
import { getLimits, MAX_MESSAGE_CHARS } from '../config/limits.js';
import { isValidObjectId } from '../utils/http.js';
import { consumeDailyQuota } from '../services/usageService.js';

const messageSendSchema = z.object({
  chatId: z.string().refine(isValidObjectId, 'Invalid chat ID'),
  content: z
    .string()
    .trim()
    .min(1, 'Message content cannot be empty')
    .max(MAX_MESSAGE_CHARS, `Message content cannot exceed ${MAX_MESSAGE_CHARS} characters`),
});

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

/**
 * Configure Socket.IO authentication and real-time chat event handlers
 * @param {import('socket.io').Server} io
 * @param {{ runAgent?: typeof defaultRunAgent }} [deps] - injectable for tests
 */
export const setupSocketIO = (io, deps = {}) => {
  const runAgent = deps.runAgent || defaultRunAgent;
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

    const replyError = (chatId, error) => {
      socket.emit('agent:error', {
        error,
        chatId: typeof chatId === 'string' && isValidObjectId(chatId) ? chatId : null,
      });
    };

    /**
     * Handle incoming chat message
     */
    socket.on('message:send', async (payload) => {
      const rawChatId = payload && typeof payload === 'object' ? payload.chatId : undefined;
      try {
        const parsed = messageSendSchema.safeParse(payload);
        if (!parsed.success) {
          return replyError(rawChatId, parsed.error.issues[0]?.message || 'Invalid message payload');
        }
        const { chatId, content } = parsed.data;

        if (!throttle.take(socket.userId)) {
          return replyError(chatId, 'You are sending messages too quickly. Please wait a moment.');
        }

        // Validate chat ownership
        const chat = await Chat.findOne({ _id: chatId, userId: socket.userId });
        if (!chat) {
          return replyError(chatId, 'Chat not found or access denied');
        }

        if (!(await consumeDailyQuota(socket.userId, 'message'))) {
          return replyError(chatId, 'Daily message limit reached. Please try again tomorrow.');
        }

        // 1. Save incoming user message to MongoDB before agent processing
        const userMessage = await Message.create({
          chatId: chat._id,
          role: 'user',
          content,
          usedSearch: false,
          sources: [],
        });

        // Notify user socket that message is saved and processing started
        io.to(userRoom).emit('message:received', userMessage);
        io.to(userRoom).emit('agent:thinking', { chatId: chat._id });

        // 2. Invoke Delvo AI Agent (with automatic multi-turn context from DB)
        const agentResult = await runAgent({
          input: content,
          chatId: chat._id,
        });

        // 3. Save assistant's reply to MongoDB with search flags & citations
        const assistantMessage = await Message.create({
          chatId: chat._id,
          role: 'assistant',
          content: agentResult.reply,
          usedSearch: agentResult.usedSearch,
          sources: agentResult.sources || [],
        });

        // Update chat updatedAt timestamp and set title if default
        if (chat.title === 'New Chat') {
          chat.title = content.slice(0, 40) + (content.length > 40 ? '...' : '');
        }
        chat.updatedAt = new Date();
        await chat.save();

        // 4. Emit the assistant's reply back to the user's specific room (not broadcast)
        io.to(userRoom).emit('message:response', {
          message: assistantMessage,
          chatId: chat._id,
        });

        console.log(
          `[Socket.IO]: Dispatched agent response for chat ${chat._id} (search: ${agentResult.usedSearch})`
        );
      } catch (error) {
        console.error('[Socket.IO message:send Error]:', error);
        io.to(userRoom).emit('agent:error', {
          error: 'Failed to process message with AI agent',
          chatId: typeof rawChatId === 'string' && isValidObjectId(rawChatId) ? rawChatId : null,
        });
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Socket.IO]: User disconnected (${socket.userId})`);
    });
  });

  return { throttle };
};

export default setupSocketIO;
