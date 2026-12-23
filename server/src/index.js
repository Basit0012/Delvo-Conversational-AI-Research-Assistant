// Load .env exactly once, before any other module reads process.env.
import 'dotenv/config';

import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { getJwtSecret } from './config/jwt.js';
import { createServer } from './app.js';
import { recoverInterrupted } from './services/ingestionQueue.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const { app, server, io, throttle, turns, ingestion } = createServer();

let shuttingDown = false;

const shutdown = async (reason, exitCode = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[Server]: Shutting down (${reason})...`);

  const forceExit = setTimeout(() => {
    console.error('[Server]: Graceful shutdown timed out; forcing exit.');
    process.exit(exitCode || 1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  try {
    throttle.stop();
    // Stop in-flight model/tool calls and ingestion so nothing keeps billing after exit.
    turns.cancelAll('shutdown');
    ingestion.cancelAll();
    // io.close() disconnects sockets and closes the underlying HTTP server.
    await new Promise((resolve) => io.close(() => resolve()));
    await mongoose.disconnect();
    console.log('[Server]: Shutdown complete.');
  } catch (error) {
    console.error('[Server]: Error during shutdown:', error);
    exitCode = exitCode || 1;
  } finally {
    process.exit(exitCode);
  }
};

process.on('unhandledRejection', (reason) => {
  console.error('[Process]: Unhandled promise rejection:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[Process]: Uncaught exception:', error);
  // Process state is unknown after an uncaught exception: close cleanly and exit non-zero.
  shutdown('uncaughtException', 1);
});

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

const PORT = process.env.PORT ?? 5000;

const startServer = async () => {
  try {
    getJwtSecret(); // Fail startup immediately if JWT_SECRET is missing or empty
    if (!process.env.MISTRAL_API_KEY) {
      console.warn('[Server]: MISTRAL_API_KEY is not set; the AI agent and document indexing will fail.');
    }
    if (!process.env.TAVILY_API_KEY) {
      console.warn('[Server]: TAVILY_API_KEY is not set; live web search is disabled.');
    }
    await connectDB();
    const interrupted = await recoverInterrupted();
    if (interrupted) console.warn(`[Server]: Marked ${interrupted} interrupted upload(s) as failed.`);
    server.listen(PORT, () => {
      console.log(`[Server]: Delvo server listening on port ${server.address().port}`);
    });
  } catch (error) {
    console.error('[Server]: Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();

export { app, server, io };
