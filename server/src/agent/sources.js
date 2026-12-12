/**
 * Per-turn source registry (FR-AGENT-05 / AGT-04).
 *
 * Every tool call in a turn registers its results here and gets back one global number
 * per source, so `[n]` in the model's text always means "source n of this turn" no matter
 * how many tool calls ran. Duplicate web URLs and duplicate document chunks share a number.
 */
export class SourceRegistry {
  constructor() {
    /** @type {Array<{n:number,kind:'web'|'doc',title:string,url:string,snippet:string,fileId?:string,page?:number|null}>} */
    this.sources = [];
    this.byKey = new Map();
    this.webSearchCount = 0;
    this.docHitCount = 0;
  }

  /**
   * @param {{kind:'web'|'doc', title?:string, url?:string, snippet?:string, fileId?:string, chunkId?:string, page?:number|null}} source
   * @returns {number} the turn-wide source number
   */
  add(source) {
    const key =
      source.kind === 'web'
        ? `web:${normalizeUrl(source.url)}`
        : `doc:${source.chunkId || `${source.fileId}:${source.snippet?.slice(0, 80)}`}`;
    const existing = this.byKey.get(key);
    if (existing) return existing.n;

    const entry = {
      n: this.sources.length + 1,
      kind: source.kind,
      title: source.title || (source.kind === 'web' ? 'Untitled' : 'Document'),
      url: source.kind === 'web' ? source.url || '' : '',
      snippet: source.snippet || '',
      ...(source.kind === 'doc' ? { fileId: source.fileId, page: source.page ?? null } : {}),
    };
    this.sources.push(entry);
    this.byKey.set(key, entry);
    if (source.kind === 'doc') this.docHitCount += 1;
    return entry.n;
  }

  recordWebSearch() {
    this.webSearchCount += 1;
  }

  get usedWebSearch() {
    return this.webSearchCount > 0;
  }

  get usedDocs() {
    return this.docHitCount > 0;
  }
}

const normalizeUrl = (url) => {
  try {
    const u = new URL(url);
    u.hash = '';
    return u.toString().replace(/\/$/, '');
  } catch {
    return String(url || '');
  }
};

// [1], [2, 3], [1][2] — but not markdown links "[text](url)" or footnote-style "[^1]".
const CITATION_RE = /([ \t]?)\[(\d{1,3}(?:\s*,\s*\d{1,3})*)\](?!\()/g;

/**
 * Keep only cited sources and renumber them 1..k in order of first citation, rewriting
 * the markers in the text to match. Markers pointing at unknown sources are removed.
 *
 * @param {string} text
 * @param {SourceRegistry} registry
 * @returns {{ text: string, sources: Array<object> }}
 */
export const finalizeCitations = (text, registry) => {
  const known = new Map(registry.sources.map((s) => [s.n, s]));
  const renumber = new Map();
  const kept = [];

  // The optional leading space is captured so that a dropped marker takes it along.
  const rewritten = String(text || '').replace(CITATION_RE, (match, lead, list) => {
    const numbers = list
      .split(',')
      .map((v) => Number.parseInt(v.trim(), 10))
      .filter((n) => known.has(n));
    if (numbers.length === 0) return '';
    const mapped = [];
    for (const n of numbers) {
      if (!renumber.has(n)) {
        renumber.set(n, kept.length + 1);
        kept.push({ ...known.get(n), n: kept.length + 1 });
      }
      const m = renumber.get(n);
      if (!mapped.includes(m)) mapped.push(m);
    }
    return lead + mapped.map((m) => `[${m}]`).join('');
  });

  return { text: rewritten, sources: kept };
};

/** Remove citation markers (used when replaying old answers as history). */
export const stripCitations = (text) => String(text || '').replace(CITATION_RE, '');

export default { SourceRegistry, finalizeCitations, stripCitations };
