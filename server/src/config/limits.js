/**
 * Runtime limits, read from the environment each time they are needed so that
 * tests (and operators restarting with new env) get the configured values.
 * A value of 0 for a cap/limit disables that cap.
 */

const intFromEnv = (name, fallback) => {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export const MAX_MESSAGE_CHARS = 8000;

export const getLimits = () => ({
  // REST: /api/auth/* per IP
  authRateWindowMs: intFromEnv('AUTH_RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000),
  authRateMax: intFromEnv('AUTH_RATE_LIMIT_MAX', 20),
  // REST: file uploads per user
  uploadRateWindowMs: intFromEnv('UPLOAD_RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000),
  uploadRateMax: intFromEnv('UPLOAD_RATE_LIMIT_MAX', 10),
  // Socket: message:send per user
  socketMessageWindowMs: intFromEnv('SOCKET_MESSAGE_RATE_WINDOW_MS', 60 * 1000),
  socketMessageMax: intFromEnv('SOCKET_MESSAGE_RATE_MAX', 10),
  // Daily per-user caps (UTC day)
  dailyMessageCap: intFromEnv('DAILY_MESSAGE_CAP', 200),
  dailyUploadCap: intFromEnv('DAILY_UPLOAD_CAP', 20),
  // Documents
  maxFilesPerChat: intFromEnv('MAX_FILES_PER_CHAT', 20),
  maxChunksPerUser: intFromEnv('MAX_CHUNKS_PER_USER', 20000),
  maxChunksPerChat: intFromEnv('MAX_CHUNKS_PER_CHAT', 2000), // in-process search fallback only
  ingestionConcurrency: Math.max(1, intFromEnv('INGESTION_CONCURRENCY', 2)),
});

/** Agent budgets (FR-AGENT-10/12, NFR-COST-02). */
export const AGENT_LIMITS = Object.freeze({
  maxModelCalls: 4,
  maxWebSearches: 3,
  historyTokenBudget: 6000,
  modelTimeoutMs: 60_000,
  modelMaxRetries: 2,
  toolTimeoutMs: 15_000,
});

export const getVectorSearchMode = () =>
  (process.env.VECTOR_SEARCH || '').trim().toLowerCase() === 'atlas' ? 'atlas' : 'memory';

export const getAtlasVectorIndex = () =>
  (process.env.ATLAS_VECTOR_INDEX || '').trim() || 'filechunk_embedding';

/**
 * Parse TRUST_PROXY into a value accepted by Express' `trust proxy` setting.
 * "true"/"false", a hop count ("1"), or a list/preset ("loopback, 10.0.0.0/8").
 */
export const getTrustProxySetting = () => {
  const raw = (process.env.TRUST_PROXY || '').trim();
  if (raw === '' || raw.toLowerCase() === 'false') return false;
  if (raw.toLowerCase() === 'true') return true;
  if (/^\d+$/.test(raw)) return Number.parseInt(raw, 10);
  return raw;
};

export default { getLimits, getTrustProxySetting, getVectorSearchMode, getAtlasVectorIndex, AGENT_LIMITS, MAX_MESSAGE_CHARS };
