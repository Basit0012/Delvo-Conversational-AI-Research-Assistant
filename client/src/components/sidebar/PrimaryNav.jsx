import React from 'react';
import { Plus } from 'lucide-react';
import Tooltip from './Tooltip';

// Clean SVG icons matching Delvo aesthetic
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

const PRIMARY_ITEMS = [
  { id: 'computer', label: 'Computer', icon: ComputerIcon, shortcut: '⌥C' },
  { id: 'artifacts', label: 'Artifacts', icon: ArtifactsIcon, shortcut: '⌥A' },
  { id: 'customize', label: 'Customize', icon: CustomizeIcon, shortcut: '⌥S' },
];

/**
 * PrimaryNav Component
 * Flat bordered New Research CTA (no gradient, no drop shadow) + Computer, Artifacts, Customize.
 * Tooltips rendered only when collapsed for nav items.
 */
export function PrimaryNav({
  isCollapsed = false,
  activeItem = null,
  onSelectItem,
  onNewChat,
}) {
  const isMac = typeof window !== 'undefined' && navigator.platform?.toUpperCase().indexOf('MAC') >= 0;
  const newShortcut = isMac ? '⌥N' : 'Alt+N';

  if (isCollapsed) {
    return (
      <div className="flex flex-col items-center gap-1 px-2 pt-1 pb-2">
        {/* Flat Bordered CTA (Collapsed) */}
        <Tooltip content="New Research" shortcut={newShortcut} side="right" enabled={true}>
          <button
            type="button"
            onClick={onNewChat}
            aria-label="New Research"
            style={{
              backgroundColor: 'var(--bg-surface, #1C1D24)',
              borderColor: 'var(--border-subtle, #2A2B33)',
              borderRadius: 'var(--radius-sm, 6px)',
              color: 'var(--accent, #7C92FF)',
              transitionDuration: 'var(--motion-fast, 140ms)',
            }}
            className="flex h-9 w-9 items-center justify-center border cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:border-[var(--accent,#7C92FF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
          >
            <Plus className="h-4 w-4" />
          </button>
        </Tooltip>

        <div
          style={{ backgroundColor: 'var(--border-subtle, #2A2B33)' }}
          className="my-1 h-[1px] w-5"
        />

        {/* Primary Nav Items (Collapsed) */}
        {PRIMARY_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeItem === item.id;
          return (
            <Tooltip
              key={item.id}
              content={item.label}
              shortcut={item.shortcut}
              side="right"
              enabled={true}
            >
              <button
                type="button"
                onClick={() => onSelectItem && onSelectItem(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                style={{
                  borderRadius: 'var(--radius-sm, 6px)',
                  backgroundColor: isActive ? 'var(--bg-active-accent, rgba(124,146,255,.14))' : 'transparent',
                  color: isActive ? 'var(--accent, #7C92FF)' : 'var(--text-secondary, #9B9BA8)',
                  transitionDuration: 'var(--motion-fast, 140ms)',
                }}
                className="flex h-9 w-9 items-center justify-center cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
              >
                <Icon className="h-4 w-4" />
              </button>
            </Tooltip>
          );
        })}
      </div>
    );
  }

  return (
    <div className="px-2 pt-1 pb-2 space-y-1.5 select-none">
      {/* Primary CTA — Flat Bordered Button (NO gradient, NO drop shadow) */}
      <button
        type="button"
        onClick={onNewChat}
        aria-label="New Research"
        style={{
          backgroundColor: 'var(--bg-surface, #1C1D24)',
          borderColor: 'var(--border-subtle, #2A2B33)',
          borderRadius: 'var(--radius-sm, 6px)',
          color: 'var(--text-primary, #EBEBEF)',
          transitionDuration: 'var(--motion-fast, 140ms)',
        }}
        className="flex w-full items-center justify-between border px-2.5 py-1.5 text-xs font-medium text-left cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:border-[var(--accent,#7C92FF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
      >
        <span className="flex items-center gap-2">
          <Plus className="h-3.5 w-3.5 text-[var(--accent,#7C92FF)]" />
          <span>New Research</span>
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
          {newShortcut}
        </kbd>
      </button>

      {/* Primary Destinations (Computer, Artifacts, Customize) */}
      <div className="space-y-0.5 pt-0.5">
        {PRIMARY_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeItem === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectItem && onSelectItem(item.id)}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              style={{
                borderRadius: 'var(--radius-sm, 6px)',
                backgroundColor: isActive ? 'var(--bg-active-accent, rgba(124,146,255,.14))' : 'transparent',
                color: isActive ? 'var(--text-primary, #EBEBEF)' : 'var(--text-secondary, #9B9BA8)',
                transitionDuration: 'var(--motion-fast, 140ms)',
              }}
              className="flex w-full items-center justify-between px-2.5 py-1.5 text-xs text-left cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
            >
              <span className="flex items-center gap-2">
                <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-[var(--accent,#7C92FF)]' : 'text-[var(--text-tertiary,#6A6B76)]'}`} />
                <span>{item.label}</span>
              </span>
              <span
                style={{ color: 'var(--text-tertiary, #6A6B76)' }}
                className="text-[10px] font-mono opacity-0 hover:opacity-100"
              >
                {item.shortcut}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default PrimaryNav;
