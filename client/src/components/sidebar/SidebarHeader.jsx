import React from 'react';
import { PanelLeft, Search } from 'lucide-react';
import Tooltip from './Tooltip';
import DelvoLogo from '../DelvoLogo';

/**
 * SidebarHeader Component
 * Left: Logo + Delvo Research name
 * Right: Search button (⌘K) + Collapse sidebar button (⌘B)
 */
export function SidebarHeader({
  brandName = 'Delvo Research',
  isCollapsed = false,
  onToggleCollapse,
  onOpenSearch,
}) {
  const isMac = typeof window !== 'undefined' && navigator.platform?.toUpperCase().indexOf('MAC') >= 0;
  const toggleShortcut = isMac ? '⌘B' : 'Ctrl+B';
  const searchShortcut = isMac ? '⌘K' : 'Ctrl+K';
  const tooltipText = isCollapsed ? 'Expand sidebar' : 'Collapse sidebar';

  return (
    <div
      className={`flex items-center px-3 pt-3 pb-2 select-none ${
        isCollapsed ? 'flex-col gap-2 items-center' : 'justify-between'
      }`}
    >
      {/* Brand logo & title */}
      {!isCollapsed ? (
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            style={{
              backgroundColor: 'var(--bg-surface, #1C1D24)',
              borderColor: 'var(--border-subtle, #2A2B33)',
              borderRadius: 'var(--radius-sm, 6px)',
              color: 'var(--text-primary, #EBEBEF)',
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center border"
          >
            <DelvoLogo variant="glyph" size={16} />
          </span>
          <span
            style={{ color: 'var(--text-primary, #EBEBEF)' }}
            className="truncate text-xs font-medium tracking-tight"
          >
            {brandName}
          </span>
        </div>
      ) : (
        <Tooltip content={brandName} side="right" enabled={true}>
          <span
            style={{
              backgroundColor: 'var(--bg-surface, #1C1D24)',
              borderColor: 'var(--border-subtle, #2A2B33)',
              borderRadius: 'var(--radius-sm, 6px)',
              color: 'var(--text-primary, #EBEBEF)',
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center border cursor-default"
          >
            <DelvoLogo variant="glyph" size={16} />
          </span>
        </Tooltip>
      )}

      {/* Right Actions: Search + Collapse Toggle */}
      {!isCollapsed ? (
        <div className="flex items-center gap-0.5">
          {/* Quick Search trigger button */}
          <Tooltip content="Search" shortcut={searchShortcut} side="bottom" enabled={true}>
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search"
              style={{
                borderRadius: 'var(--radius-sm, 6px)',
                color: 'var(--text-secondary, #9B9BA8)',
                transitionDuration: 'var(--motion-fast, 140ms)',
              }}
              className="flex h-7 w-7 items-center justify-center cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          {/* Collapse Toggle Button */}
          <Tooltip content={tooltipText} shortcut={toggleShortcut} side="bottom" enabled={true}>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={tooltipText}
              style={{
                borderRadius: 'var(--radius-sm, 6px)',
                color: 'var(--text-secondary, #9B9BA8)',
                transitionDuration: 'var(--motion-fast, 140ms)',
              }}
              className="hidden md:flex h-7 w-7 items-center justify-center cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>
      ) : (
        /* In collapsed mode, toggle button sits below logo */
        <Tooltip content={tooltipText} shortcut={toggleShortcut} side="right" enabled={true}>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={tooltipText}
            style={{
              borderRadius: 'var(--radius-sm, 6px)',
              color: 'var(--text-secondary, #9B9BA8)',
              transitionDuration: 'var(--motion-fast, 140ms)',
            }}
            className="hidden md:flex h-7 w-7 items-center justify-center cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        </Tooltip>
      )}
    </div>
  );
}

export default SidebarHeader;
