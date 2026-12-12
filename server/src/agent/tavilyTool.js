import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { tavily } from '@tavily/core';
import { AGENT_LIMITS } from '../config/limits.js';
import { SourceRegistry } from './sources.js';
import { withTimeout, isAbortError } from './abort.js';

export const WEB_SEARCH_UNAVAILABLE_MESSAGE =
  'Web search is unavailable: live web search is not configured on this server. ' +
  'Answer using your existing knowledge and tell the user that live web search is currently unavailable.';

const SNIPPET_MAX_CHARS = 1200;

let searchClientOverride = null;

/** Override the Tavily client for every tool created afterwards (tests). Pass null to reset. */
export const setSearchClient = (client) => {
  searchClientOverride = client;
};

/**
 * Tavily web search tool. The client is created lazily, so the server runs without
 * TAVILY_API_KEY. Results are numbered through the turn's SourceRegistry.
 *
 * @param {{
 *   apiKey?: string,
 *   client?: { search: Function },
 *   registry?: SourceRegistry,
 *   onStatus?: (phase: string, detail?: string) => void,
 *   onResults?: Function,
 *   timeoutMs?: number,
 * }} [options]
 */
export const createTavilyTool = (options = {}) => {
  const registry = options.registry || new SourceRegistry();
  const timeoutMs = options.timeoutMs ?? AGENT_LIMITS.toolTimeoutMs;
  let client = options.client || null;

  const getClient = () => {
    if (client) return client;
    if (searchClientOverride) return searchClientOverride;
    const apiKey = options.apiKey || process.env.TAVILY_API_KEY;
    if (!apiKey || !apiKey.trim()) return null;
    client = tavily({ apiKey: apiKey.trim() });
    return client;
  };

  return tool(
    async ({ query }, config) => {
      const searchClient = getClient();
      if (!searchClient) {
        console.warn('[Tavily Tool]: TAVILY_API_KEY not configured; web search unavailable');
        return WEB_SEARCH_UNAVAILABLE_MESSAGE;
      }

      options.onStatus?.('searching_web', query);
      try {
        const response = await withTimeout(
          () =>
            searchClient.search(query, {
              maxResults: 5,
              timeout: Math.ceil(timeoutMs / 1000),
            }),
          { timeoutMs, signal: config?.signal }
        );
        registry.recordWebSearch();

        const results = (response?.results || []).map((r) => ({
          kind: 'web',
          title: r.title || 'Untitled',
          url: r.url || '',
          snippet: String(r.content || '').slice(0, SNIPPET_MAX_CHARS),
        }));
        options.onResults?.(results, query);

        if (results.length === 0) {
          return 'No web search results found for this query.';
        }

        return results
          .map((s) => {
            const n = registry.add(s);
            return `[${n}] ${s.title}\nURL: ${s.url}\n${s.snippet}\n`;
          })
          .join('\n');
      } catch (error) {
        if (isAbortError(error) && config?.signal?.aborted) throw error;
        console.error(`[Tavily Search Error]: ${error.message}`);
        return 'Search failed. Answer using your best existing knowledge and tell the user that live search was temporarily unavailable.';
      }
    },
    {
      name: 'tavily_search',
      description:
        'Searches the live web for current information. Use for recent events or facts you are not sure of.',
      schema: z.object({
        query: z.string().min(1).max(400).describe('The web search query'),
      }),
    }
  );
};

export default createTavilyTool;
