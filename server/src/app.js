import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { Server } from 'socket.io';

import { getLimits, getTrustProxySetting } from './config/limits.js';
import authRoutes from './routes/auth.js';
import createChatRoutes from './routes/chats.js';
import createFileRoutes from './routes/files.js';
import setupSocketIO from './socket/index.js';
import { TurnManager } from './services/turnManager.js';
import { IngestionQueue } from './services/ingestionQueue.js';
import { isDuplicateKeyError } from './utils/http.js';

const getClientUrl = () => process.env.CLIENT_URL || 'http://localhost:5173';

/**
 * Build the Express application. Rate limiters are created per app so each
 * instance (and each test) gets its own counters.
 *
 * @param {{ turns?: TurnManager, ingestion?: IngestionQueue }} [deps]
 */
export const createApp = ({ turns = new TurnManager(), ingestion = new IngestionQueue() } = {}) => {
  const app = express();
  const limits = getLimits();
  const clientUrl = getClientUrl();

  app.disable('x-powered-by');
  app.set('trust proxy', getTrustProxySetting());

  app.use(helmet());
  app.use(
    cors({
      origin: clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '100kb' }));

  const authLimiter = rateLimit({
    windowMs: limits.authRateWindowMs,
    limit: limits.authRateMax || Number.MAX_SAFE_INTEGER,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Credential endpoints are POSTs; GET /me is already behind a valid token.
    skip: (req) => req.method === 'GET',
    message: { error: 'Too many authentication attempts. Please try again later.' },
  });

  const uploadLimiter = rateLimit({
    windowMs: limits.uploadRateWindowMs,
    limit: limits.uploadRateMax || Number.MAX_SAFE_INTEGER,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Runs after authentication, so key by user rather than IP.
    keyGenerator: (req) => `user:${req.userId}`,
    message: { error: 'Too many uploads. Please try again later.' },
  });

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // API Routes
  app.use('/api/auth', authLimiter, authRoutes);
  // File routes are mounted first: they authenticate per route, so requests that are
  // not file routes fall through to the chat router without a second auth lookup.
  app.use('/api/chats', createFileRoutes({ uploadLimiter, ingestion }));
  app.use('/api/chats', createChatRoutes({ turns, ingestion }));

  // 404 Handler for unmatched routes
  app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  // Global Error Handler: never leak internal error messages
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (isDuplicateKeyError(err)) {
      return res.status(409).json({ error: 'Resource already exists' });
    }
    const status = Number.isInteger(err.status || err.statusCode) ? err.status || err.statusCode : 500;
    if (status >= 500) {
      console.error('[Server Error]:', err);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
    // Errors from body-parser etc. mark client-safe messages with `expose`.
    return res.status(status).json({ error: err.expose ? err.message : 'Bad Request' });
  });

  return app;
};

/**
 * Build the HTTP server + Socket.IO server around a fresh app.
 * @param {{ runAgentTurn?: Function }} [deps] - injectable agent for tests
 */
export const createServer = (deps = {}) => {
  const turns = new TurnManager();
  // `io` is created below; the queue only notifies after jobs finish, by which time it exists.
  let io = null;
  const ingestion = new IngestionQueue({
    concurrency: getLimits().ingestionConcurrency,
    notify: (userId, event, payload) => io?.to(`user:${userId}`).emit(event, payload),
  });

  const app = createApp({ turns, ingestion });
  const server = http.createServer(app);
  const clientUrl = getClientUrl();

  io = new Server(server, {
    cors: {
      origin: clientUrl,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    maxHttpBufferSize: 100 * 1024,
  });

  const { throttle } = setupSocketIO(io, { ...deps, turns });

  return { app, server, io, throttle, turns, ingestion };
};

export default createServer;
