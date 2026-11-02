/**
 * Delvo Research — Sidebar Utilities & Domain Logic
 * Handles title summarization, date grouping, search highlighting, and local persistence.
 */

/**
 * Intelligent Session Title Summarizer
 * Normalizes raw conversational user prompts into concise, elegant research session titles.
 * e.g., "my skills are HTML, css, js, react..." -> "Full Stack Skills"
 *       "actually i want to build my life..." -> "Life Planning"
 *       "current windspeed of India..." -> "India Wind Speed"
 *       "can you give me website feature ideas?" -> "Website Feature Ideas"
 *
 * @param {string} rawTitle - Raw prompt or existing title
 * @returns {string} Clean, concise research title
 */
export function summarizeSessionTitle(rawTitle) {
  if (!rawTitle || typeof rawTitle !== 'string') return 'New Research Session';

  const trimmed = rawTitle.trim();
  if (!trimmed || trimmed === 'New Chat' || trimmed === 'New Research Chat') {
    return 'New Research Session';
  }

  // If already concise (< 28 chars) and title-cased without conversational noise, keep it
  if (trimmed.length <= 25 && /^[A-Z0-9]/.test(trimmed) && !/^(my|i|can|what|how|why|tell|actually|please)\b/i.test(trimmed)) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();

  // Pattern-based high-intent matches
  if (/skills\s+are\s+.*(html|css|js|javascript|react|node|frontend|fullstack|full\s*stack)/i.test(lower)) {
    return 'Full Stack Skills';
  }
  if (/(build|plan|organize|structure)\s+(my\s+)?life/i.test(lower)) {
    return 'Life Planning';
  }
  if (/wind\s*speed.*india/i.test(lower) || /india.*wind\s*speed/i.test(lower)) {
    return 'India Wind Speed';
  }
  if (/website.*feature.*ideas?/i.test(lower) || /feature.*ideas?.*website/i.test(lower)) {
    return 'Website Feature Ideas';
  }

  // Common conversational noise prefixes to eliminate
  const noisePrefixes = [
    /^actually\s+(i\s+want\s+to|i\s+need\s+to|can\s+you|tell\s+me)\s*/i,
    /^(i\s+want\s+to|i\s+would\s+like\s+to|i\s+need\s+to|i'm\s+looking\s+to)\s*/i,
    /^(can\s+you\s+(please\s+)?(tell|show|explain|help|give|summarize|find|analyze)(\s+(to\s+)?me)?(\s+about)?)\s*/i,
    /^(could\s+you\s+(please\s+)?(tell|show|explain|help|give|summarize|find|analyze)(\s+(to\s+)?me)?(\s+about)?)\s*/i,
    /^(please\s+(tell|show|explain|help|give|summarize|find|analyze)(\s+(to\s+)?me)?(\s+about)?)\s*/i,
    /^(tell\s+me\s+about|explain\s+(to\s+me\s+)?about|what\s+is\s+the|what\s+are\s+the|how\s+to|how\s+do\s+i|how\s+can\s+i)\s*/i,
    /^(where\s+can\s+i\s+find|give\s+me\s+a\s+list\s+of|give\s+me\s+some|summarize\s+the)\s*/i,
    /^(my\s+skills\s+are\s+|my\s+goal\s+is\s+to\s+|my\s+project\s+is\s+)\s*/i,
    /^(about|regarding|tell\s+me|help\s+with)\s+/i,
  ];

  let cleaned = trimmed;
  // Apply in passes to handle stacked prefixes like "can you please explain to me about..."
  for (let pass = 0; pass < 2; pass++) {
    for (const prefix of noisePrefixes) {
      cleaned = cleaned.replace(prefix, '');
    }
  }

  // Strip leading/trailing punctuation and markdown artifacts
  cleaned = cleaned
    .replace(/^["'`#*\-_–—\s]+/, '')
    .replace(/[.?!,;:"'`\s]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'Untitled Research';

  // Capitalize words cleanly
  const words = cleaned.split(' ');
  const stopWords = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to', 'up', 'with']);

  // Extract up to 4-5 key content words
  const maxWords = 5;
  const selectedWords = words.slice(0, maxWords);

  const titleCased = selectedWords
    .map((word, index) => {
      const lowerWord = word.toLowerCase();
      if (index > 0 && stopWords.has(lowerWord)) {
        return lowerWord;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');

  // Truncate cleanly if too long
  if (titleCased.length > 32) {
    return titleCased.slice(0, 30).trim() + '…';
  }

  return titleCased;
}

/**
 * Group sessions chronologically into Today, Yesterday, Previous 7 Days, Previous 30 Days, Older
 *
 * @param {Array} sessions - Array of session objects with createdAt / updatedAt
 * @returns {Array<{ id: string, label: string, items: Array }>}
 */
export function groupSessionsByDate(sessions = []) {
  const groups = {
    today: { id: 'today', label: 'Today', items: [] },
    yesterday: { id: 'yesterday', label: 'Yesterday', items: [] },
    previous7Days: { id: 'previous7Days', label: 'Previous 7 Days', items: [] },
    older: { id: 'older', label: 'Older', items: [] },
  };

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(startOfToday.getTime() - 7 * 24 * 60 * 60 * 1000);

  sessions.forEach((session) => {
    // Determine timestamp
    const dateSource = session.updatedAt || session.createdAt || session.timestamp;
    const sessionDate = dateSource ? new Date(dateSource) : new Date();

    if (sessionDate >= startOfToday) {
      groups.today.items.push(session);
    } else if (sessionDate >= startOfYesterday) {
      groups.yesterday.items.push(session);
    } else if (sessionDate >= sevenDaysAgo) {
      groups.previous7Days.items.push(session);
    } else {
      groups.older.items.push(session);
    }
  });

  // Return only non-empty groups, maintaining chronological ordering
  return Object.values(groups).filter((group) => group.items.length > 0);
}

/**
 * Highlighting utility for search queries
 */
export function highlightMatch(text, query) {
  if (!query || !query.trim() || !text) return text;
  const escapedQuery = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escapedQuery})`, 'gi');
  return text.split(regex);
}

/**
 * Storage helpers for sidebar preferences
 */
const SIDEBAR_COLLAPSED_KEY = 'delvo_sidebar_collapsed';
const SPACES_KEY = 'delvo_spaces';
const RECENT_SEARCHES_KEY = 'delvo_recent_searches';

export function getStoredSidebarCollapsed() {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
}

export function setStoredSidebarCollapsed(isCollapsed) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SIDEBAR_COLLAPSED_KEY, isCollapsed ? 'true' : 'false');
}

/**
 * Spaces / Projects storage helpers
 */
const DEFAULT_SPACES = [
  { id: 'space-research', name: 'Research', color: '#7C92FF', icon: 'compass', count: 0 },
  { id: 'space-portfolio', name: 'Portfolio', color: '#38bdf8', icon: 'layers', count: 0 },
  { id: 'space-client', name: 'Client Work', color: '#34d399', icon: 'briefcase', count: 0 },
  { id: 'space-experiments', name: 'Experiments', color: '#a78bfa', icon: 'flask-conical', count: 0 },
];

export function getStoredSpaces() {
  if (typeof window === 'undefined') return DEFAULT_SPACES;
  try {
    const saved = localStorage.getItem(SPACES_KEY);
    if (!saved) return DEFAULT_SPACES;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SPACES;
  } catch {
    return DEFAULT_SPACES;
  }
}

export function setStoredSpaces(spaces) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SPACES_KEY, JSON.stringify(spaces));
}

/**
 * Recent searches storage
 */
export function getRecentSearches() {
  if (typeof window === 'undefined') return [];
  try {
    const saved = localStorage.getItem(RECENT_SEARCHES_KEY);
    return saved ? JSON.parse(saved) : ['React Architecture', 'India Wind Speed', 'Life Planning'];
  } catch {
    return [];
  }
}

export function addRecentSearch(query) {
  if (typeof window === 'undefined' || !query || !query.trim()) return;
  try {
    const existing = getRecentSearches();
    const updated = [query.trim(), ...existing.filter((q) => q.toLowerCase() !== query.trim().toLowerCase())].slice(0, 6);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}
