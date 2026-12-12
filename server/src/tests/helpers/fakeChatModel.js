import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AIMessage, AIMessageChunk } from '@langchain/core/messages';
import { ChatGenerationChunk } from '@langchain/core/outputs';

/**
 * Scripted chat model for hermetic agent tests.
 *
 * Each step is either { text } (a final answer, streamed word by word) or
 * { toolCalls: [{ name, args }] }. A function step receives the request messages and
 * returns one of those. Records every call (messages, tool choice) for assertions.
 */
export class FakeChatModel extends BaseChatModel {
  constructor({ steps = [], tokenDelayMs = 0 } = {}) {
    super({});
    this.steps = steps;
    this.tokenDelayMs = tokenDelayMs;
    this.calls = [];
    this.boundTools = [];
    this.boundOptions = {};
  }

  _llmType() {
    return 'fake-delvo';
  }

  bindTools(tools, kwargs = {}) {
    const bound = Object.create(this);
    bound.boundTools = tools;
    bound.boundOptions = kwargs;
    return bound;
  }

  nextStep(messages, options) {
    const root = Object.getPrototypeOf(this) instanceof FakeChatModel ? Object.getPrototypeOf(this) : this;
    const index = root.calls.length;
    root.calls.push({
      messages,
      toolChoice: options?.tool_choice ?? this.boundOptions?.tool_choice,
      tools: this.boundTools.map((t) => t.name),
    });
    const step = root.steps[Math.min(index, root.steps.length - 1)] ?? { text: 'ok' };
    return typeof step === 'function' ? step(messages, { index, toolChoice: root.calls[index].toolChoice }) : step;
  }

  async _generate(messages, options) {
    const step = this.nextStep(messages, options);
    const message = new AIMessage({
      content: step.text || '',
      ...(step.toolCalls ? { tool_calls: withIds(step.toolCalls) } : {}),
    });
    return { generations: [{ message, text: step.text || '' }] };
  }

  async *_streamResponseChunks(messages, options, runManager) {
    const step = this.nextStep(messages, options);
    if (step.error) throw step.error;
    // Text first (streamed word by word), then any tool calls — like a model that says
    // "let me check" before calling a tool.
    const words = step.text ? String(step.text).split(/(?<= )/) : [];
    for (const word of words) {
      if (options?.signal?.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      if (this.tokenDelayMs) await sleep(this.tokenDelayMs, options?.signal);
      const chunk = new ChatGenerationChunk({ text: word, message: new AIMessageChunk({ content: word }) });
      yield chunk;
      // Real chat models report each token to the callbacks; the agent's message stream relies on it.
      await runManager?.handleLLMNewToken(word, undefined, undefined, undefined, undefined, { chunk });
    }
    if (words.length === 0 && !step.toolCalls) {
      // Real models always send at least one (possibly empty) chunk.
      yield new ChatGenerationChunk({ text: '', message: new AIMessageChunk({ content: '' }) });
    }
    if (step.toolCalls) {
      const calls = withIds(step.toolCalls);
      yield new ChatGenerationChunk({
        text: '',
        message: new AIMessageChunk({
          content: '',
          tool_call_chunks: calls.map((c, i) => ({
            name: c.name,
            args: JSON.stringify(c.args),
            id: c.id,
            index: i,
            type: 'tool_call_chunk',
          })),
        }),
      });
    }
  }
}

let idCounter = 0;
const withIds = (calls) =>
  calls.map((c) => ({ id: c.id || `call_${++idCounter}`, name: c.name, args: c.args, type: 'tool_call' }));

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      },
      { once: true }
    );
  });

export default FakeChatModel;
