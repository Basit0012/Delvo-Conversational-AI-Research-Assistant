import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  MessageSquare,
  Folder,
  Clock,
  ArrowRight,
  X,
} from 'lucide-react';
import {
  summarizeSessionTitle,
  highlightMatch,
  getRecentSearches,
  addRecentSearch,
  getStoredSpaces,
} from './sidebarUtils';

/**
 * CommandPalette Component
 * Global modal search (Ctrl/Cmd + K) across sessions and project spaces.
 * Flat design matching Delvo design tokens.
 */
export function CommandPalette({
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

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setRecentSearches(getRecentSearches());
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  // Global Ctrl/Cmd + K listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      if (isCmdOrCtrl && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (isOpen) {
          onClose();
        } else {
          // Open
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          // The parent can also trigger opening, but here we support escape to close
        }
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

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
      .slice(0, 6)
      .map((s) => ({
        type: 'session',
        id: s.id,
        title: summarizeSessionTitle(s.title),
        subtitle: s.rawPrompt || s.title,
        icon: MessageSquare,
        data: s,
      }));

    const matchedSpaces = spaces
      .filter((sp) => sp.name.toLowerCase().includes(q))
      .slice(0, 4)
      .map((sp) => ({
        type: 'project',
        id: sp.id,
        title: sp.name,
        subtitle: 'Project Space',
        icon: Folder,
        color: sp.color,
        data: sp,
      }));

    return [...matchedSessions, ...matchedSpaces];
  }, [query, sessions, spaces]);

  const handleInputKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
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

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center pt-[14vh] p-4 bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        style={{
          backgroundColor: 'var(--bg-surface, #1C1D24)',
          borderColor: 'var(--border-subtle, #2A2B33)',
          borderRadius: 'var(--radius-lg, 12px)',
          transitionDuration: 'var(--motion-base, 230ms)',
        }}
        className="relative w-full max-w-lg border overflow-hidden select-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div
          style={{ borderColor: 'var(--border-subtle, #2A2B33)' }}
          className="flex items-center gap-2.5 px-3.5 py-3 border-b"
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-tertiary, #6A6B76)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search sessions and spaces..."
            style={{ color: 'var(--text-primary, #EBEBEF)' }}
            className="flex-1 bg-transparent text-sm placeholder-[var(--text-tertiary,#6A6B76)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              style={{ color: 'var(--text-tertiary, #6A6B76)' }}
              className="p-1 hover:text-[var(--text-primary,#EBEBEF)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd
            style={{
              backgroundColor: 'var(--bg-canvas, #16171C)',
              borderColor: 'var(--border-subtle, #2A2B33)',
              color: 'var(--text-tertiary, #6A6B76)',
              borderRadius: 'var(--radius-sm, 6px)',
            }}
            className="border px-1.5 py-0.5 text-[10px] font-mono leading-none"
          >
            ESC
          </kbd>
        </div>

        {/* Results Area */}
        <div className="max-h-[340px] overflow-y-auto p-1.5">
          {/* Empty Query State: Recent Searches & Shortcuts */}
          {!query.trim() && (
            <div className="p-2 space-y-3">
              {recentSearches.length > 0 && (
                <div>
                  <p
                    style={{ color: 'var(--text-tertiary, #6A6B76)' }}
                    className="px-2 text-[11px] font-medium uppercase tracking-wider"
                  >
                    Recent Searches
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 px-1">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        style={{
                          backgroundColor: 'var(--bg-surface-2, #212228)',
                          borderColor: 'var(--border-subtle, #2A2B33)',
                          borderRadius: 'var(--radius-sm, 6px)',
                          color: 'var(--text-secondary, #9B9BA8)',
                          transitionDuration: 'var(--motion-fast, 140ms)',
                        }}
                        className="inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] cursor-pointer"
                      >
                        <Clock className="h-3 w-3" />
                        <span>{term}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {sessions.length > 0 && (
                <div>
                  <p
                    style={{ color: 'var(--text-tertiary, #6A6B76)' }}
                    className="px-2 text-[11px] font-medium uppercase tracking-wider"
                  >
                    Recent Sessions
                  </p>
                  <div className="mt-1 space-y-0.5">
                    {sessions.slice(0, 4).map((session) => (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => {
                          if (onSelectSession) onSelectSession(session.id);
                          onClose();
                        }}
                        style={{
                          borderRadius: 'var(--radius-sm, 6px)',
                          color: 'var(--text-secondary, #9B9BA8)',
                          transitionDuration: 'var(--motion-fast, 140ms)',
                        }}
                        className="flex w-full items-center justify-between px-2.5 py-1.5 text-xs text-left cursor-pointer hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)]"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary,#6A6B76)]" />
                          <span className="truncate">{summarizeSessionTitle(session.title)}</span>
                        </span>
                        <ArrowRight className="h-3 w-3 text-[var(--text-tertiary,#6A6B76)]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Results List */}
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
                    style={{
                      borderRadius: 'var(--radius-md, 9px)',
                      backgroundColor: isSelected ? 'var(--bg-active-accent, rgba(124,146,255,.14))' : 'transparent',
                      color: isSelected ? 'var(--text-primary, #EBEBEF)' : 'var(--text-secondary, #9B9BA8)',
                      transitionDuration: 'var(--motion-fast, 140ms)',
                    }}
                    className="flex w-full items-center justify-between px-2.5 py-2 text-xs text-left cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        style={{
                          backgroundColor: 'var(--bg-surface-2, #212228)',
                          borderColor: 'var(--border-subtle, #2A2B33)',
                          borderRadius: 'var(--radius-sm, 6px)',
                          color: item.color || 'var(--accent, #7C92FF)',
                        }}
                        className="flex h-6 w-6 shrink-0 items-center justify-center border"
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[var(--text-primary,#EBEBEF)]">
                          {Array.isArray(matchParts)
                            ? matchParts.map((part, i) =>
                                part.toLowerCase() === query.toLowerCase() ? (
                                  <span
                                    key={i}
                                    style={{ color: 'var(--accent-strong, #95A7FF)' }}
                                    className="underline font-semibold"
                                  >
                                    {part}
                                  </span>
                                ) : (
                                  <span key={i}>{part}</span>
                                )
                              )
                            : item.title}
                        </p>
                        <p
                          style={{ color: 'var(--text-tertiary, #6A6B76)' }}
                          className="truncate text-[11px]"
                        >
                          {item.subtitle}
                        </p>
                      </div>
                    </div>

                    <span
                      style={{
                        color: 'var(--text-tertiary, #6A6B76)',
                        borderColor: 'var(--border-subtle, #2A2B33)',
                        borderRadius: '4px',
                      }}
                      className="border px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider ml-2"
                    >
                      {item.type}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Empty State */}
          {query.trim() && searchResults.length === 0 && (
            <div className="py-8 text-center">
              <p
                style={{ color: 'var(--text-primary, #EBEBEF)' }}
                className="text-xs font-medium"
              >
                No matching research found
              </p>
              <p
                style={{ color: 'var(--text-tertiary, #6A6B76)' }}
                className="text-[11px] mt-1"
              >
                No sessions or spaces match &ldquo;{query}&rdquo;.
              </p>
            </div>
          )}
        </div>

        {/* Footer Navigation Hints */}
        <div
          style={{
            borderColor: 'var(--border-subtle, #2A2B33)',
            backgroundColor: 'var(--bg-canvas, #16171C)',
            color: 'var(--text-tertiary, #6A6B76)',
          }}
          className="flex items-center justify-between px-3.5 py-2 border-t text-[11px]"
        >
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>ESC Close</span>
          </div>
          <span>Delvo Research</span>
        </div>
      </div>
    </div>
  );
}

export default CommandPalette;
