import React from 'react';
import { Plus, Search, Sparkles } from 'lucide-react';
import { cn } from '../../lib/utils';
import SidebarTooltip from './SidebarTooltip';

// Distinctive brand icons matching Delvo aesthetic
function ComputerIcon({ className = 'h-4 w-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <line x1="8" y1="12" x2="10" y2="12" strokeWidth="2.5" />
      <line x1="14" y1="12" x2="16" y2="12" strokeWidth="2.5" />
    </svg>
  );
}

function ArtifactsIcon({ className = 'h-4 w-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <line x1="9" y1="3" x2="9" y2="21" />
    </svg>
  );
}

function CustomizeIcon({ className = 'h-4 w-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2.5l7.5 4.33v8.67L12 21.5l-7.5-4.33V6.83L12 2.5z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

const PRIMARY_NAV_ITEMS = [
  { id: 'computer', label: 'Computer', icon: ComputerIcon, shortcut: '⌥C' },
  { id: 'artifacts', label: 'Artifacts', icon: ArtifactsIcon, shortcut: '⌥A' },
  { id: 'customize', label: 'Customize', icon: CustomizeIcon, shortcut: '⌥S' },
];

/**
 * SidebarPrimaryNav Component
 * Houses the prominent New Research CTA, primary system destinations, and search trigger.
 */
export function SidebarPrimaryNav({
  isCollapsed = false,
  activeItem = null,
  onSelectItem,
  onNewChat,
  onOpenCommandPalette,
}) {
  const isMac = typeof window !== 'undefined' && navigator.platform?.toUpperCase().indexOf('MAC') >= 0;
  const searchShortcut = isMac ? '⌘K' : 'Ctrl+K';
  const newShortcut = isMac ? '⌥N' : 'Alt+N';

  if (isCollapsed) {
    return (
      <div className="flex flex-col items-center gap-1.5 px-2 py-2">
        {/* Primary CTA (Collapsed) */}
        <SidebarTooltip content="New Research" shortcut={newShortcut} side="right">
          <button
            type="button"
            onClick={onNewChat}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 border border-sky-400/25 text-sky-400 hover:bg-sky-500/25 hover:border-sky-400/40 active:scale-95 transition-all duration-150 shadow-sm"
            aria-label="New Research"
          >
            <Plus className="h-4 w-4" />
          </button>
        </SidebarTooltip>

        {/* Global Search Trigger (Collapsed) */}
        <SidebarTooltip content="Search" shortcut={searchShortcut} side="right">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 hover:bg-white/5 hover:text-white transition-all duration-150"
            aria-label="Quick Search"
          >
            <Search className="h-4 w-4" />
          </button>
        </SidebarTooltip>

        <div className="my-1 h-[1px] w-6 bg-white/5" />

        {/* Primary Nav Items (Collapsed) */}
        {PRIMARY_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeItem === item.id;
          return (
            <SidebarTooltip
              key={item.id}
              content={item.label}
              shortcut={item.shortcut}
              side="right"
            >
              <button
                type="button"
                onClick={() => onSelectItem && onSelectItem(item.id)}
                className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-lg transition-all duration-150',
                  isActive
                    ? 'bg-white/10 text-white font-medium ring-1 ring-white/15'
                    : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                )}
                aria-label={item.label}
              >
                <Icon className="h-4 w-4" />
              </button>
            </SidebarTooltip>
          );
        })}
      </div>
    );
  }

  return (
    <div className="px-2 pt-2 pb-3 space-y-2">
      {/* Elevated Primary CTA — New Research */}
      <button
        type="button"
        onClick={onNewChat}
        className={cn(
          'group relative flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium transition-all duration-150 outline-none select-none',
          'bg-gradient-to-b from-white/[0.08] to-white/[0.03] text-neutral-100',
          'border border-white/10 hover:border-white/20 hover:bg-white/10 hover:text-white',
          'shadow-[0_1px_2px_rgba(0,0,0,0.4)] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-sky-400/50'
        )}
      >
        <span className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-sky-500/20 text-sky-400 group-hover:bg-sky-500/30 group-hover:scale-105 transition-all">
            <Plus className="h-3.5 w-3.5" />
          </span>
          <span className="tracking-[-0.01em]">New Research</span>
        </span>
        <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-neutral-400 group-hover:text-neutral-300 transition-colors">
          {newShortcut}
        </kbd>
      </button>

      {/* Quick Search / Command Palette Input Bar */}
      <button
        type="button"
        onClick={onOpenCommandPalette}
        className={cn(
          'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-neutral-400 transition-all duration-150',
          'bg-white/[0.03] border border-white/5 hover:border-white/10 hover:bg-white/[0.06] hover:text-neutral-200'
        )}
      >
        <span className="flex items-center gap-2">
          <Search className="h-3.5 w-3.5 text-neutral-400" />
          <span>Search or command...</span>
        </span>
        <kbd className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-mono text-neutral-400">
          {searchShortcut}
        </kbd>
      </button>

      {/* Primary Destinations (Computer, Artifacts, Customize) */}
      <div className="space-y-0.5 pt-1">
        {PRIMARY_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeItem === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectItem && onSelectItem(item.id)}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-all duration-150 text-left select-none',
                isActive
                  ? 'bg-white/10 text-white font-medium'
                  : 'text-neutral-300 hover:bg-white/[0.04] hover:text-white'
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-sky-400' : 'text-neutral-400')} />
                <span>{item.label}</span>
              </span>
              <span className="text-[10px] font-mono text-neutral-400 opacity-0 hover:opacity-100 transition-opacity">
                {item.shortcut}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default SidebarPrimaryNav;
