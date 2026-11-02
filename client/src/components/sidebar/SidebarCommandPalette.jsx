import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  MessageSquare,
  Folder,
  FileCode,
  Clock,
  ArrowRight,
  X,
  Sparkles,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  summarizeSessionTitle,
  highlightMatch,
  getRecentSearches,
  addRecentSearch,
  getStoredSpaces,
} from './sidebarUtils';

const DEFAULT_ARTIFACTS = [
  { id: 'art-1', title: 'Full Stack Roadmap 2026', type: 'document', tag: 'Architecture' },
  { id: 'art-2', title: 'Global Wind Velocity Heatmap', type: 'visualization', tag: 'Data' },
  { id: 'art-3', title: 'LangChain Agent Tool Runner', type: 'code', tag: 'Agent' },
];

/**
 * SidebarCommandPalette Component
 * Global modal search across sessions, project spaces, and artifacts with keyboard navigation.
 */
export function SidebarCommandPalette({
  isOpen,
  onClose,
  sessions = [],
  onSelectSession,
  onSelectProject,
}) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState(getRecentSearches);
  const inputRef = useRef(null);

  const spaces = useMemo(() => getStoredSpaces(), []);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setRecentSearches(getRecentSearches());
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Compute matched items
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const matchedSessions = sessions
      .filter((s) => {
        const title = (s.title || '').toLowerCase();
        const rawPrompt = (s.rawPrompt || '').toLowerCase();
        return title.includes(q) || rawPrompt.includes(q);
      })
      .slice(0, 5)
      .map((s) => ({
        type: 'session',
        id: s.id,
        title: summarizeSessionTitle(s.title),
        subtitle: s.title,
        icon: MessageSquare,
        data: s,
      }));

    const matchedSpaces = spaces
      .filter((sp) => sp.name.toLowerCase().includes(q))
      .slice(0, 3)
      .map((sp) => ({
        type: 'project',
        id: sp.id,
        title: sp.name,
        subtitle: 'Project Space',
        icon: Folder,
        data: sp,
      }));

    const matchedArtifacts = DEFAULT_ARTIFACTS
      .filter((a) => a.title.toLowerCase().includes(q) || a.tag.toLowerCase().includes(q))
      .slice(0, 3)
      .map((a) => ({
        type: 'artifact',
        id: a.id,
        title: a.title,
        subtitle: `Artifact · ${a.tag}`,
        icon: FileCode,
        data: a,
      }));

    return [...matchedSessions, ...matchedSpaces, ...matchedArtifacts];
  }, [query, sessions, spaces]);

  // Handle keyboard navigation
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (searchResults.length > 0 ? (prev + 1) % searchResults.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (searchResults.length > 0 ? (prev - 1 + searchResults.length) % searchResults.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (searchResults.length > 0 && searchResults[selectedIndex]) {
        handleSelectItem(searchResults[selectedIndex]);
      }
    }
  };

  const handleSelectItem = (item) => {
    if (query.trim()) {
      addRecentSearch(query.trim());
    }

    if (item.type === 'session' && onSelectSession) {
      onSelectSession(item.id);
    } else if (item.type === 'project' && onSelectProject) {
      onSelectProject(item.id);
    }
    onClose();
  };

  const handleRecentClick = (text) => {
    setQuery(text);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center pt-[15vh] bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl rounded-2xl bg-[#161616] border border-white/10 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/5">
          <Search className="h-4 w-4 text-neutral-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search sessions, spaces, or artifacts..."
            className="flex-1 bg-transparent text-sm text-white placeholder-neutral-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 rounded text-neutral-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="rounded bg-white/5 px-2 py-0.5 text-[10px] font-mono text-neutral-400">
            ESC
          </kbd>
        </div>

        {/* Search Content */}
        <div className="max-h-[380px] overflow-y-auto p-2">
          {/* If query is empty, show recent searches & quick categories */}
          {!query.trim() && (
            <div className="p-2 space-y-3">
              {recentSearches.length > 0 && (
                <div>
                  <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-neutral-500">
                    Recent Searches
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5 px-2">
                    {recentSearches.map((rec) => (
                      <button
                        key={rec}
                        type="button"
                        onClick={() => handleRecentClick(rec)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-white/5 hover:bg-white/10 px-2.5 py-1 text-xs text-neutral-300 hover:text-white transition-colors"
                      >
                        <Clock className="h-3 w-3 text-neutral-400" />
                        <span>{rec}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-neutral-500">
                  Quick Navigation
                </p>
                <div className="mt-1 space-y-0.5">
                  {sessions.slice(0, 3).map((session) => (
                    <button
                      key={session.id}
                      type="button"
                      onClick={() => {
                        onSelectSession(session.id);
                        onClose();
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-neutral-300 hover:bg-white/5 hover:text-white transition-colors"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <MessageSquare className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                        <span className="truncate">{summarizeSessionTitle(session.title)}</span>
                      </span>
                      <ArrowRight className="h-3 w-3 text-neutral-400" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* If searching and results found */}
          {query.trim() && searchResults.length > 0 && (
            <div className="space-y-0.5">
              {searchResults.map((item, index) => {
                const Icon = item.icon;
                const isSelected = index === selectedIndex;
                const matchParts = highlightMatch(item.title, query);

                return (
                  <button
                    key={`${item.type}-${item.id}`}
                    type="button"
                    onClick={() => handleSelectItem(item)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition-colors select-none',
                      isSelected
                        ? 'bg-white/10 text-white'
                        : 'text-neutral-300 hover:bg-white/5 hover:text-white'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                          item.type === 'session' && 'bg-sky-500/15 text-sky-400',
                          item.type === 'project' && 'bg-purple-500/15 text-purple-400',
                          item.type === 'artifact' && 'bg-emerald-500/15 text-emerald-400'
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-white">
                          {Array.isArray(matchParts)
                            ? matchParts.map((part, i) =>
                                part.toLowerCase() === query.toLowerCase() ? (
                                  <span key={i} className="text-sky-400 underline font-semibold">
                                    {part}
                                  </span>
                                ) : (
                                  <span key={i}>{part}</span>
                                )
                              )
                            : item.title}
                        </p>
                        <p className="truncate text-[11px] text-neutral-400">{item.subtitle}</p>
                      </div>
                    </div>

                    <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-white/5 text-neutral-400 shrink-0 ml-2">
                      {item.type}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Empty state when searching with no matches */}
          {query.trim() && searchResults.length === 0 && (
            <div className="py-10 text-center">
              <p className="text-xs font-medium text-neutral-300">No matching research found</p>
              <p className="text-[11px] text-neutral-500 mt-1">
                Nothing matched &ldquo;{query}&rdquo; in sessions, spaces, or artifacts.
              </p>
            </div>
          )}
        </div>

        {/* Footer hints */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-white/5 bg-white/[0.01] text-[11px] text-neutral-500">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>ESC Close</span>
          </div>
          <span>Delvo Intelligence</span>
        </div>
      </div>
    </div>
  );
}

export default SidebarCommandPalette;
