import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { searchFileChunks } from '../services/embeddingService.js';
import { sanitizeFileName } from '../utils/fileName.js';
import { AGENT_LIMITS } from '../config/limits.js';
import { SourceRegistry } from './sources.js';
import { withTimeout, isAbortError } from './abort.js';

/**
 * LangChain tool searching the documents uploaded to ONE chat.
 * STRICT ISOLATION: chatId is bound at construction and cannot be changed by the model.
 *
 * @param {{
 *   chatId: string|import('mongoose').Types.ObjectId,
 *   registry?: SourceRegistry,
 *   onStatus?: (phase: string, detail?: string) => void,
 *   onResults?: Function,
 *   timeoutMs?: number,
 * }} options
 */
export const createDocSearchTool = (options = {}) => {
  const { chatId } = options;
  if (!chatId) {
    throw new Error('chatId is required to construct a scoped document search tool');
  }
  const registry = options.registry || new SourceRegistry();
  const timeoutMs = options.timeoutMs ?? AGENT_LIMITS.toolTimeoutMs;

  return tool(
    async ({ query }, config) => {
      options.onStatus?.('searching_docs', query);
      try {
        const results = await withTimeout(
          () => searchFileChunks({ chatId, query, topK: 4, minScore: 0.35 }),
          { timeoutMs, signal: config?.signal }
        );
        options.onResults?.(results, query);

        if (!results || results.length === 0) {
          return 'No relevant passages found in the uploaded documents for this chat.';
        }

        return results
          .map((r) => {
            // File names are user-controlled: sanitize so they cannot break the prompt framing.
            const fileName = sanitizeFileName(r.fileName);
            const n = registry.add({
              kind: 'doc',
              title: r.page ? `${fileName}, p. ${r.page}` : fileName,
              snippet: r.text,
              fileId: r.fileId,
              chunkId: r.chunkId,
              page: r.page ?? null,
            });
            const where = r.page ? ` (page ${r.page})` : '';
            return `[${n}] From "${fileName}"${where}:\n${r.text}\n`;
          })
          .join('\n---\n');
      } catch (error) {
        if (isAbortError(error) && config?.signal?.aborted) throw error;
        console.error(`[DocSearch Tool Error]: ${error.message}`);
        return 'Failed to search uploaded documents due to a server error. Answer without document excerpts and tell the user the document search failed.';
      }
    },
    {
      name: 'search_uploaded_docs',
      description:
        'Searches the documents (PDF, DOCX, TXT, MD) the user uploaded to THIS conversation. Use whenever the user asks about their file, document, report or data.',
      schema: z.object({
        query: z.string().min(1).max(400).describe('What to look for in the uploaded documents'),
      }),
    }
  );
};

export default createDocSearchTool;
