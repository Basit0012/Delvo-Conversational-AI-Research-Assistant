import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { tavily } from '@tavily/core';

export const WEB_SEARCH_UNAVAILABLE_MESSAGE =
  'Web search is unavailable: live web search is not configured on this server. ' +
  'Answer using your existing knowledge and tell the user that live web search is currently unavailable.';

/**
 * Factory function to create a Tavily search tool with optional callbacks.
 * The Tavily client is created lazily on first use, so the server can start
 * (and the agent can still answer) without TAVILY_API_KEY.
 *
 * @param {{ apiKey?: string, onResults?: Function, client?: { search: Function } }} [options]
 */
export const createTavilyTool = (options = {}) => {
  let client = options.client || null;

  const getClient = () => {
    if (client) return client;
    const apiKey = options.apiKey || process.env.TAVILY_API_KEY;
    if (!apiKey || !apiKey.trim()) return null;
    client = tavily({ apiKey: apiKey.trim() });
    return client;
  };

  return tool(
    async ({ query }) => {
      const searchClient = getClient();
      if (!searchClient) {
        console.warn('[Tavily Tool]: TAVILY_API_KEY not configured; web search unavailable');
        return WEB_SEARCH_UNAVAILABLE_MESSAGE;
      }

      console.log(`[Tavily Tool]: Searching web for query: "${query}"`);
      try {
        const response = await searchClient.search(query, {
          maxResults: 5,
        });

        const rawResults = response.results || [];
        const sources = rawResults.map((r) => ({
          title: r.title || 'Untitled',
          url: r.url || '',
          snippet: r.content || '',
        }));

        // Trigger optional callback for capturing structured sources for MongoDB
        if (typeof options.onResults === 'function') {
          options.onResults(sources, query);
        }

        if (sources.length === 0) {
          return 'No web search results found for this query.';
        }

        // Format results as clean, readable text for the LLM
        return sources
          .map(
            (s, index) =>
              `[Source ${index + 1}]:\nTitle: ${s.title}\nURL: ${s.url}\nSnippet: ${s.snippet}\n`
          )
          .join('\n');
      } catch (error) {
        console.error(`[Tavily Search Error]: ${error.message}`);
        return 'Search failed. Please answer using your best existing knowledge without search results, and inform the user that live search was temporarily unavailable.';
      }
    },
    {
      name: 'tavily_search',
      description:
        'Searches the web for current information. Use only when the question requires information you do not already know or that may have changed recently.',
      schema: z.object({
        query: z.string().describe('The search query string to look up on the web'),
      }),
    }
  );
};

export default createTavilyTool;
