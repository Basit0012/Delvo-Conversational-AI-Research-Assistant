import { HumanMessage, AIMessage } from '@langchain/core/messages';
import Message from '../models/Message.js';
import { AGENT_LIMITS } from '../config/limits.js';
import { stripCitations } from './sources.js';

/** Rough token estimate (~4 characters per token) — good enough for a budget. */
export const estimateTokens = (text) => Math.ceil(String(text || '').length / 4) + 4;

/**
 * Choose history newest-first until the token budget is spent (FR-AGENT-10), then return
 * it oldest-first as LangChain messages. Citation markers are stripped from earlier answers
 * because their sources are not replayed (AGT-08).
 *
 * @param {Array<{role:string, content:string}>} dbMessages chronological
 * @param {number} [budget]
 */
export const selectHistory = (dbMessages, budget = AGENT_LIMITS.historyTokenBudget) => {
  const picked = [];
  let used = 0;
  for (let i = dbMessages.length - 1; i >= 0; i--) {
    const msg = dbMessages[i];
    if (msg.role !== 'user' && msg.role !== 'assistant') continue;
    const content = msg.role === 'assistant' ? stripCitations(msg.content) : msg.content;
    if (!content?.trim()) continue;
    const cost = estimateTokens(content);
    if (used + cost > budget) break;
    used += cost;
    picked.push(msg.role === 'user' ? new HumanMessage(content) : new AIMessage(content));
  }
  return picked.reverse();
};

/**
 * Load history for a chat, excluding messages at or after `beforeMessageId`
 * (the turn's own user message).
 */
export const loadHistory = async (chatId, { before } = {}) => {
  const filter = { chatId, ...(before ? { createdAt: { $lt: before } } : {}) };
  const recent = await Message.find(filter)
    .sort({ createdAt: -1 })
    .limit(60)
    .select('role content createdAt')
    .lean();
  return selectHistory(recent.reverse());
};

export default { estimateTokens, selectHistory, loadHistory };
