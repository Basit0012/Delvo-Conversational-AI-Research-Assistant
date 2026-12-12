import { ChatMistralAI } from '@langchain/mistralai';
import { createAgent, createMiddleware, toolCallLimitMiddleware } from 'langchain';
import { HumanMessage } from '@langchain/core/messages';

import { AGENT_LIMITS } from '../config/limits.js';
import { createTavilyTool } from './tavilyTool.js';
import { createDocSearchTool } from './docSearchTool.js';
import { SourceRegistry, finalizeCitations } from './sources.js';
import { buildSystemPrompt } from './prompt.js';

export const DEFAULT_MISTRAL_MODEL = 'mistral-medium-latest';

/**
 * ChatMistralAI with a per-call timeout (FR-AGENT-12): each model call gets its own
 * 60 s deadline, combined with the turn's abort signal.
 */
class TimedChatMistralAI extends ChatMistralAI {
  constructor(fields) {
    super(fields);
    this.callTimeoutMs = fields.callTimeoutMs;
  }

  withDeadline(options) {
    const deadline = AbortSignal.timeout(this.callTimeoutMs);
    return { ...options, signal: options?.signal ? AbortSignal.any([options.signal, deadline]) : deadline };
  }

  async _generate(messages, options, runManager) {
    return super._generate(messages, this.withDeadline(options), runManager);
  }

  async *_streamResponseChunks(messages, options, runManager) {
    yield* super._streamResponseChunks(messages, this.withDeadline(options), runManager);
  }
}

let chatModelOverride = null;
let cachedModel = null;

/**
 * Override the chat model (tests inject a fake so no network call is made).
 * Pass null to restore the default lazily-created Mistral client.
 */
export const setChatModel = (model) => {
  chatModelOverride = model;
};

export const getChatModel = () => {
  if (chatModelOverride) return chatModelOverride;
  if (!cachedModel) {
    const apiKey = process.env.MISTRAL_API_KEY;
    if (!apiKey) {
      throw new Error('MISTRAL_API_KEY is not configured for the AI agent');
    }
    cachedModel = new TimedChatMistralAI({
      model: process.env.MISTRAL_MODEL || DEFAULT_MISTRAL_MODEL,
      apiKey,
      temperature: 0.3,
      streaming: true,
      maxRetries: AGENT_LIMITS.modelMaxRetries,
      callTimeoutMs: AGENT_LIMITS.modelTimeoutMs,
    });
  }
  return cachedModel;
};

/**
 * Cap model calls per turn (NFR-COST-02). Instead of ending with an internal
 * "limit reached" message (AGT-07), the last allowed call is made with tool use disabled,
 * so the model has to write its answer from what it already has.
 */
const finalAnswerOnLastStep = (maxModelCalls) => {
  let calls = 0;
  return createMiddleware({
    name: 'DelvoFinalAnswerOnLastStep',
    wrapModelCall: async (request, handler) => {
      calls += 1;
      if (calls >= maxModelCalls) {
        return handler({ ...request, toolChoice: 'none' });
      }
      return handler(request);
    },
  });
};

export class AgentStepLimitError extends Error {}

const messageText = (msg) => {
  if (!msg) return '';
  if (typeof msg.content === 'string') return msg.content;
  if (Array.isArray(msg.content)) {
    return msg.content
      .map((part) => (typeof part === 'string' ? part : part?.type === 'text' ? part.text : ''))
      .join('');
  }
  return '';
};

const messageType = (msg) => (typeof msg?._getType === 'function' ? msg._getType() : msg?.type);

/**
 * Run one agent turn, streaming text as it is generated.
 *
 * @param {{
 *   input: string,
 *   history?: import('@langchain/core/messages').BaseMessage[],
 *   chatId?: string|null,
 *   hasDocs?: boolean,
 *   signal?: AbortSignal,
 *   onToken?: (delta: string) => void,
 *   onStatus?: (phase: 'thinking'|'searching_web'|'searching_docs'|'writing', detail?: string) => void,
 *   now?: Date,
 * }} params
 * @returns {Promise<{ content: string, sources: object[], usedWebSearch: boolean, usedDocs: boolean, stopped: boolean }>}
 */
export const runAgentTurn = async ({
  input,
  history = [],
  chatId = null,
  hasDocs = Boolean(chatId),
  signal,
  onToken = () => {},
  onStatus = () => {},
  now = new Date(),
}) => {
  const registry = new SourceRegistry();
  let phase = null;
  const setPhase = (next, detail) => {
    if (next === phase && !detail) return;
    phase = next;
    onStatus(next, detail);
  };

  const tools = [createTavilyTool({ registry, onStatus: setPhase })];
  if (chatId && hasDocs) {
    tools.push(createDocSearchTool({ chatId, registry, onStatus: setPhase }));
  }

  const agent = createAgent({
    model: getChatModel(),
    tools,
    systemPrompt: buildSystemPrompt({ now, hasDocs: Boolean(chatId && hasDocs) }),
    middleware: [
      finalAnswerOnLastStep(AGENT_LIMITS.maxModelCalls),
      toolCallLimitMiddleware({
        toolName: 'tavily_search',
        runLimit: AGENT_LIMITS.maxWebSearches,
        exitBehavior: 'continue',
      }),
    ],
  });

  setPhase('thinking');

  // Text of the model step currently streaming; reset when a tool runs, so a short
  // "let me search" preamble is not kept as the answer.
  let stepText = '';
  let finalState = null;
  let stopped = false;

  try {
    const stream = await agent.stream(
      { messages: [...history, new HumanMessage(input)] },
      {
        streamMode: ['messages', 'values'],
        signal,
        recursionLimit: AGENT_LIMITS.maxModelCalls * 2 + 6,
      }
    );

    for await (const [mode, chunk] of stream) {
      if (mode === 'values') {
        finalState = chunk;
        continue;
      }
      const [msg] = chunk;
      const type = messageType(msg);
      if (type === 'tool') {
        stepText = '';
        continue;
      }
      if (type !== 'ai' && type !== 'AIMessageChunk') continue;
      const delta = messageText(msg);
      if (!delta) continue;
      if (phase !== 'writing') setPhase('writing');
      stepText += delta;
      onToken(delta);
    }
  } catch (error) {
    if (signal?.aborted) {
      stopped = true;
    } else {
      throw error;
    }
  }

  let content;
  if (stopped) {
    content = stepText;
  } else {
    const messages = finalState?.messages || [];
    const last = [...messages].reverse().find((m) => messageType(m) === 'ai');
    content = messageText(last) || stepText;
    if (!content.trim()) {
      throw new AgentStepLimitError('The agent did not produce an answer');
    }
  }

  const finalized = finalizeCitations(content, registry);
  return {
    content: finalized.text,
    sources: finalized.sources,
    usedWebSearch: registry.usedWebSearch,
    usedDocs: registry.usedDocs,
    stopped,
  };
};

export default runAgentTurn;
