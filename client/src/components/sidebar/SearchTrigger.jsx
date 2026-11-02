import React from 'react';
import { Search } from 'lucide-react';
import Tooltip from './Tooltip';

/**
 * SearchTrigger Component
 * Opens CommandPalette, displays ⌘K hint, responsive to collapsed state
 */
export function SearchTrigger({
  isCollapsed = false,
  onClick,
}) {
  const isMac = typeof window !== 'undefined' && navigator.platform?.toUpperCase().indexOf('MAC') >= 0;
  const searchShortcut = isMac ? '⌘K' : 'Ctrl+K';

  if (isCollapsed) {
    return (
      <Tooltip content="Search" shortcut={searchShortcut} side="right" enabled={true}>
        <button
          type="button"
          onClick={onClick}
          aria-label="Search or command palette"
          style={{
            borderRadius: 'var(--radius-sm, 6px)',
            color: 'var(--text-secondary, #9B9BA8)',
            transitionDuration: 'var(--motion-fast, 140ms)',
          }}
          className="flex h-9 w-9 items-center justify-center cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
        >
          <Search className="h-4 w-4" />
        </button>
      </Tooltip>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Search or command palette"
      style={{
        backgroundColor: 'var(--bg-surface, #1C1D24)',
        borderColor: 'var(--border-subtle, #2A2B33)',
        borderRadius: 'var(--radius-sm, 6px)',
        color: 'var(--text-secondary, #9B9BA8)',
        transitionDuration: 'var(--motion-fast, 140ms)',
      }}
      className="flex w-full items-center justify-between border px-2.5 py-1.5 text-xs text-left cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:border-[var(--border-subtle,#2A2B33)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)] select-none"
    >
      <span className="flex items-center gap-2">
        <Search className="h-3.5 w-3.5" style={{ color: 'var(--text-tertiary, #6A6B76)' }} />
        <span>Search or command...</span>
      </span>
      <kbd
        style={{
          backgroundColor: 'var(--bg-canvas, #16171C)',
          borderColor: 'var(--border-subtle, #2A2B33)',
          color: 'var(--text-tertiary, #6A6B76)',
          borderRadius: '4px',
        }}
        className="border px-1 py-0.5 text-[10px] font-mono leading-none"
      >
        {searchShortcut}
      </kbd>
    </button>
  );
}

export default SearchTrigger;
