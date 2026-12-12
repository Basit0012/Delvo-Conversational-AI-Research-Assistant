import mongoose from 'mongoose';
import { MistralAIEmbeddings } from '@langchain/mistralai';
import FileChunk from '../models/FileChunk.js';
import { getLimits, getVectorSearchMode, getAtlasVectorIndex, AGENT_LIMITS } from '../config/limits.js';
import { withTimeout } from '../agent/abort.js';

const EMBED_BATCH_TIMEOUT_MS = 60_000;

let embeddingsClient = null;

/**
 * Override the embeddings client (tests inject a fake so no network call is made).
 * Pass null to restore the default lazily-created Mistral client.
 * @param {{ embedQuery: Function, embedDocuments: Function } | null} client
 */
export const setEmbeddingsClient = (client) => {
  embeddingsClient = client;
};

export const getEmbeddingsClient = () => {
  if (!embeddingsClient) {
    const apiKey = process.env.MISTRAL_API_KEY;
    if (!apiKey) {
      throw new Error('MISTRAL_API_KEY is not configured for embeddings');
    }
    embeddingsClient = new MistralAIEmbeddings({
      apiKey,
      model: 'mistral-embed',
      maxRetries: 2,
    });
  }
  return embeddingsClient;
};

/**
 * Generate embedding vector for a single text string
 * @param {string} text
 * @returns {Promise<number[]>}
 */
export const getEmbedding = async (text) => {
  const client = getEmbeddingsClient();
  return withTimeout(() => client.embedQuery(text), { timeoutMs: AGENT_LIMITS.toolTimeoutMs });
};

/**
 * Generate embedding vectors for multiple text strings
 * @param {string[]} texts
 * @returns {Promise<number[][]>}
 */
export const getEmbeddings = async (texts) => {
  if (!texts || texts.length === 0) return [];
  const client = getEmbeddingsClient();
  return withTimeout(() => client.embedDocuments(texts), { timeoutMs: EMBED_BATCH_TIMEOUT_MS });
};

/**
 * Compute cosine similarity between two numeric vectors
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number}
 */
export const cosineSimilarity = (a, b) => {
  if (!a || !b || a.length !== b.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};

const toObjectId = (id) => (id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(String(id)));

const toResult = (chunk, score) => ({
  chunkId: chunk._id.toString(),
  fileId: chunk.fileId.toString(),
  fileName: chunk.metadata?.fileName || 'document',
  page: chunk.metadata?.pageNumber ?? null,
  text: chunk.text,
  chunkIndex: chunk.chunkIndex,
  score,
});

/**
 * Atlas Vector Search. Requires a vector index (ATLAS_VECTOR_INDEX, default
 * "filechunk_embedding") on `embedding` (1024 dims, cosine) with `chatId` as a filter field.
 */
const atlasSearch = async ({ chatId, queryVec, topK, minScore }) => {
  const docs = await FileChunk.aggregate([
    {
      $vectorSearch: {
        index: getAtlasVectorIndex(),
        path: 'embedding',
        queryVector: queryVec,
        filter: { chatId: { $eq: toObjectId(chatId) } },
        numCandidates: Math.max(100, topK * 25),
        limit: topK,
      },
    },
    {
      $project: {
        fileId: 1,
        text: 1,
        chunkIndex: 1,
        metadata: 1,
        // Atlas cosine scores are normalised to [0, 1]: map back to [-1, 1] to match the fallback.
        score: { $subtract: [{ $multiply: [{ $meta: 'vectorSearchScore' }, 2] }, 1] },
      },
    },
  ]);
  return docs.filter((d) => d.score >= minScore).map((d) => toResult(d, d.score));
};

/**
 * In-process fallback: scores every chunk of the chat (bounded by MAX_CHUNKS_PER_CHAT,
 * which ingestion also enforces), in a deterministic order, then loads text only for the
 * top K.
 */
const memorySearch = async ({ chatId, queryVec, topK, minScore }) => {
  const { maxChunksPerChat } = getLimits();
  const vectors = await FileChunk.find({ chatId })
    .sort({ fileId: 1, chunkIndex: 1 })
    .select('embedding')
    .limit(maxChunksPerChat || 2000)
    .lean();
  if (vectors.length === 0) return [];

  const top = vectors
    .map((v) => ({ id: v._id, score: cosineSimilarity(queryVec, v.embedding) }))
    .filter((v) => v.score >= minScore)
    .sort((a, b) => b.score - a.score || String(a.id).localeCompare(String(b.id)))
    .slice(0, topK);
  if (top.length === 0) return [];

  const docs = await FileChunk.find({ _id: { $in: top.map((t) => t.id) }, chatId })
    .select('fileId text chunkIndex metadata')
    .lean();
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  return top.filter((t) => byId.has(String(t.id))).map((t) => toResult(byId.get(String(t.id)), t.score));
};

/**
 * Vector similarity search strictly scoped to one chat (FR-RAG-03).
 * GUARANTEE: never searches across chats or returns chunks belonging to other chats.
 *
 * @param {{ chatId: string|import('mongoose').Types.ObjectId, query: string, topK?: number, minScore?: number }} options
 * @returns {Promise<Array<{ chunkId: string, fileId: string, fileName: string, page: number|null, text: string, score: number, chunkIndex: number }>>}
 */
export const searchFileChunks = async ({ chatId, query, topK = 4, minScore = 0.4 }) => {
  if (!chatId) {
    throw new Error('chatId is strictly required for document search isolation');
  }
  if (!(await FileChunk.exists({ chatId }))) {
    return [];
  }

  const queryVec = await getEmbedding(query);
  return getVectorSearchMode() === 'atlas'
    ? atlasSearch({ chatId, queryVec, topK, minScore })
    : memorySearch({ chatId, queryVec, topK, minScore });
};

export default {
  setEmbeddingsClient,
  getEmbeddingsClient,
  getEmbedding,
  getEmbeddings,
  cosineSimilarity,
  searchFileChunks,
};
