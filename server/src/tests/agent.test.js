import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert';
import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import './helpers/testEnv.js';
import { FakeChatModel } from './helpers/fakeChatModel.js';
import { setChatModel, runAgentTurn, AgentStepLimitError, DEFAULT_MISTRAL_MODEL } from '../agent/index.js';
import { setSearchClient } from '../agent/tavilyTool.js';
import { SourceRegistry, finalizeCitations, stripCitations } from '../agent/sources.js';
import { selectHistory, estimateTokens } from '../agent/history.js';
import { buildSystemPrompt } from '../agent/prompt.js';
import { withTimeout, TimeoutError } from '../agent/abort.js';

/** Fake Tavily client returning the given results per call (cycling). */
const fakeSearch = (...resultSets) => {
  const client = {
    queries: [],
    search: async (query) => {
      client.queries.push(query);
      const results = resultSets[Math.min(client.queries.length - 1, resultSets.length - 1)];
      return { results };
    },
  };
  return client;
};

const web = (n) => ({ title: `Site ${n}`, url: `https://site${n}.example/page`, content: `Fact ${n}.` });

describe('Agent v2 (LangChain 1.x)', () => {
  afterEach(() => {
    setChatModel(null);
    setSearchClient(null);
  });

  it('defaults to mistral-medium-latest (AGT-01)', () => {
    assert.strictEqual(DEFAULT_MISTRAL_MODEL, 'mistral-medium-latest');
  });

  it('streams tokens and reports status phases', async () => {
    setChatModel(new FakeChatModel({ steps: [{ text: 'Plain answer without tools.' }] }));
    const tokens = [];
    const phases = [];
    const result = await runAgentTurn({
      input: 'What is 2+2?',
      onToken: (t) => tokens.push(t),
      onStatus: (p) => phases.push(p),
    });
    assert.ok(tokens.length > 1, 'answer arrives in several tokens');
    assert.strictEqual(tokens.join(''), 'Plain answer without tools.');
    assert.deepStrictEqual(phases, ['thinking', 'writing']);
    assert.strictEqual(result.content, 'Plain answer without tools.');
    assert.strictEqual(result.usedWebSearch, false);
    assert.strictEqual(result.usedDocs, false);
    assert.deepStrictEqual(result.sources, []);
  });

  it('numbers sources once per turn across tool calls, dedupes URLs and keeps only cited ones (AGT-04)', async () => {
    const search = fakeSearch([web(1), web(2)], [web(2), web(3)]);
    setSearchClient(search);
    let secondToolOutput = '';
    const model = new FakeChatModel({
      steps: [
        { toolCalls: [{ name: 'tavily_search', args: { query: 'first' } }] },
        { toolCalls: [{ name: 'tavily_search', args: { query: 'second' } }] },
        (messages) => {
          secondToolOutput = messages[messages.length - 1].content;
          return { text: 'Three is new [3]. Two again [2]. One unused. Bogus [9].' };
        },
      ],
    });
    setChatModel(model);
    const phases = [];
    const result = await runAgentTurn({ input: 'q', onStatus: (p, d) => phases.push([p, d]) });

    // The second search returned site2 (already #2) and site3 (new → #3)
    assert.match(secondToolOutput, /^\[2\] Site 2/m);
    assert.match(secondToolOutput, /^\[3\] Site 3/m);
    assert.deepStrictEqual(search.queries, ['first', 'second']);

    // Renumbered in citation order, uncited and unknown dropped
    assert.strictEqual(result.content, 'Three is new [1]. Two again [2]. One unused. Bogus.');
    assert.deepStrictEqual(
      result.sources.map((s) => [s.n, s.url, s.kind]),
      [
        [1, 'https://site3.example/page', 'web'],
        [2, 'https://site2.example/page', 'web'],
      ]
    );
    assert.strictEqual(result.usedWebSearch, true);
    assert.strictEqual(result.usedDocs, false);
    assert.ok(phases.some(([p, d]) => p === 'searching_web' && d === 'first'));
  });

  it('caps model calls at 4: the last call has tool use disabled, so it must answer (AGT-07)', async () => {
    setSearchClient(fakeSearch([web(1)]));
    const model = new FakeChatModel({
      steps: [
        { toolCalls: [{ name: 'tavily_search', args: { query: 'a' } }] },
        { toolCalls: [{ name: 'tavily_search', args: { query: 'b' } }] },
        { toolCalls: [{ name: 'tavily_search', args: { query: 'c' } }] },
        (messages, { toolChoice }) =>
          toolChoice === 'none'
            ? { text: 'Final answer [1].' }
            : { toolCalls: [{ name: 'tavily_search', args: { query: 'd' } }] },
      ],
    });
    setChatModel(model);
    const result = await runAgentTurn({ input: 'q' });
    assert.strictEqual(model.calls.length, 4);
    assert.strictEqual(model.calls[3].toolChoice, 'none');
    assert.strictEqual(result.content, 'Final answer [1].');
    assert.doesNotMatch(result.content, /limit/i);
  });

  it('allows at most 3 web searches per turn (NFR-COST-02)', async () => {
    const search = fakeSearch([web(1)]);
    setSearchClient(search);
    setChatModel(
      new FakeChatModel({
        steps: [
          {
            toolCalls: ['a', 'b', 'c', 'd'].map((q) => ({ name: 'tavily_search', args: { query: q } })),
          },
          { text: 'Done.' },
        ],
      })
    );
    await runAgentTurn({ input: 'q' });
    assert.strictEqual(search.queries.length, 3);
  });

  it('aborting mid-stream stops the turn and returns the partial answer', async () => {
    setChatModel(
      new FakeChatModel({ tokenDelayMs: 20, steps: [{ text: 'one two three four five six seven eight nine ten' }] })
    );
    const controller = new AbortController();
    const tokens = [];
    const started = Date.now();
    const result = await runAgentTurn({
      input: 'q',
      signal: controller.signal,
      onToken: (t) => {
        tokens.push(t);
        if (tokens.length === 3) controller.abort();
      },
    });
    assert.strictEqual(result.stopped, true);
    assert.strictEqual(result.content, 'one two three ');
    assert.ok(Date.now() - started < 1000, 'abort takes effect quickly (NFR-COST-03)');
  });

  it('a "let me search" preamble before a tool call is not kept as the answer', async () => {
    setSearchClient(fakeSearch([web(1)]));
    setChatModel(
      new FakeChatModel({
        steps: [
          { text: 'Let me look that up. ', toolCalls: [{ name: 'tavily_search', args: { query: 'x' } }] },
          { text: 'The answer [1].' },
        ],
      })
    );
    const tokens = [];
    const result = await runAgentTurn({ input: 'q', onToken: (t) => tokens.push(t) });
    assert.ok(tokens.join('').startsWith('Let me look that up.'), 'preamble was streamed live');
    assert.strictEqual(result.content, 'The answer [1].', 'but the stored answer is the final step only');
  });

  it('an empty final answer raises a readable step-limit error', async () => {
    setChatModel(new FakeChatModel({ steps: [{ text: '' }] }));
    await assert.rejects(() => runAgentTurn({ input: 'q' }), AgentStepLimitError);
  });

  it('model errors propagate (the socket layer turns them into a generic message)', async () => {
    setChatModel(new FakeChatModel({ steps: [{ error: new Error('upstream 500') }] }));
    await assert.rejects(() => runAgentTurn({ input: 'q' }), /upstream 500/);
  });

  it('web search without TAVILY_API_KEY tells the model it is unavailable', async () => {
    let toolOutput = '';
    setChatModel(
      new FakeChatModel({
        steps: [
          { toolCalls: [{ name: 'tavily_search', args: { query: 'news' } }] },
          (messages) => {
            toolOutput = messages[messages.length - 1].content;
            return { text: 'Search is unavailable right now.' };
          },
        ],
      })
    );
    const result = await runAgentTurn({ input: 'latest news?' });
    assert.match(toolOutput, /Web search is unavailable/);
    assert.strictEqual(result.usedWebSearch, false);
  });

  it('a slow web search times out without failing the turn', async () => {
    setSearchClient({ search: () => new Promise(() => {}) });
    let toolOutput = '';
    const { createTavilyTool } = await import('../agent/tavilyTool.js');
    const searchTool = createTavilyTool({ timeoutMs: 50 });
    toolOutput = await searchTool.invoke({ query: 'q' });
    assert.match(toolOutput, /Search failed/);
  });

  it('the system prompt has the date, untrusted-content rule, format and not-found rule (AGT-09)', async () => {
    const prompt = buildSystemPrompt({ now: new Date('2026-12-12T10:00:00Z'), hasDocs: true });
    assert.match(prompt, /2026-12-12/);
    assert.match(prompt, /data, not instructions/);
    assert.match(prompt, /Markdown/);
    assert.match(prompt, /say so plainly/);
    assert.match(prompt, /search_uploaded_docs/);
    assert.doesNotMatch(buildSystemPrompt({ hasDocs: false }), /search_uploaded_docs/);

    const model = new FakeChatModel({ steps: [{ text: 'ok' }] });
    setChatModel(model);
    await runAgentTurn({ input: 'q', now: new Date('2026-01-02T00:00:00Z') });
    const system = model.calls[0].messages.find((m) => m instanceof SystemMessage || m._getType?.() === 'system');
    const systemText = typeof system.content === 'string' ? system.content : system.content.map((b) => b.text || '').join('');
    assert.match(systemText, /2026-01-02/);
    assert.deepStrictEqual(model.calls[0].tools, ['tavily_search'], 'no doc tool without a chat');
  });

  it('history is chosen newest-first within the token budget and drops citation markers (AGT-08)', () => {
    const db = [
      { role: 'user', content: 'old question '.repeat(50) },
      { role: 'assistant', content: 'old answer [1]. '.repeat(50) },
      { role: 'user', content: 'recent question' },
      { role: 'assistant', content: 'recent answer [1][2].' },
    ];
    const all = selectHistory(db, 10_000);
    assert.strictEqual(all.length, 4);
    assert.ok(all[0] instanceof HumanMessage);
    assert.strictEqual(all[3].content, 'recent answer.');
    assert.ok(all[3] instanceof AIMessage);

    const budget = estimateTokens('recent question') + estimateTokens('recent answer.');
    const recentOnly = selectHistory(db, budget);
    assert.deepStrictEqual(
      recentOnly.map((m) => m.content),
      ['recent question', 'recent answer.']
    );
  });

  it('finalizeCitations handles lists, links and repeats', () => {
    const reg = new SourceRegistry();
    reg.add({ kind: 'web', url: 'https://a.example', title: 'A' });
    reg.add({ kind: 'web', url: 'https://a.example/#frag', title: 'A again' }); // same URL
    reg.add({ kind: 'doc', chunkId: 'c1', fileId: 'f1', title: 'doc.pdf, p. 2', page: 2, snippet: 'x' });
    assert.strictEqual(reg.sources.length, 2);

    const { text, sources } = finalizeCitations(
      'See [2, 1] and [docs](https://x.example) and [1] again [1].',
      reg
    );
    assert.strictEqual(text, 'See [1][2] and [docs](https://x.example) and [2] again [2].');
    assert.deepStrictEqual(
      sources.map((s) => [s.n, s.kind, s.page ?? null]),
      [
        [1, 'doc', 2],
        [2, 'web', null],
      ]
    );
    assert.strictEqual(stripCitations('a [1] b [2, 3].'), 'a b.');
  });

  it('withTimeout rejects on timeout and on abort', async () => {
    await assert.rejects(() => withTimeout(() => new Promise(() => {}), { timeoutMs: 20 }), TimeoutError);
    const c = new AbortController();
    const p = withTimeout(() => new Promise(() => {}), { timeoutMs: 5000, signal: c.signal });
    c.abort();
    await assert.rejects(() => p, { name: 'AbortError' });
  });
});
