import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Copy,
  Archive,
  Trash2,
  Check,
  X,
  ChevronDown,
  Plus,
  Search,
  FolderInput,
} from 'lucide-react';
import Tooltip from './Tooltip';
import ContextMenu from './ContextMenu';
import { summarizeSessionTitle, groupSessionsByDate } from './sidebarUtils';

/**
 * Individual Research Session Item
 * - Active session shown via 3px left accent bar + tinted background
 * - Zero layout shift when switching active state
 * - Truncated concise title by default, full prompt shown via native title/tooltip on hover
 * - Draggable for Drag & Drop into project spaces
 * - Three-dot menu: Rename, Duplicate, Move to Space, Archive, Delete
 * - Inline rename support
 */
export function SessionItem({
  session,
  isActive = false,
  isCollapsed = false,
  onSelect,
  onRename,
  onDuplicate,
  onArchive,
  onDelete,
  onMoveToProject,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef(null);
  const inputRef = useRef(null);

  const rawTitle = session.rawPrompt || session.title || 'Untitled Session';
  const conciseTitle = summarizeSessionTitle(session.title || rawTitle);

  useEffect(() => {
    if (isEditing) {
      setEditTitle(session.title || conciseTitle);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isEditing, session.title, conciseTitle]);

  const handleSaveRename = (e) => {
    e?.stopPropagation();
    if (editTitle.trim() && editTitle.trim() !== session.title) {
      if (onRename) onRename(session.id, editTitle.trim());
    }
    setIsEditing(false);
  };

  const handleDragStart = (e) => {
    e.dataTransfer.setData('text/plain', session.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  if (isCollapsed) {
    return (
      <Tooltip content={conciseTitle} shortcut={isActive ? 'Active' : undefined} side="right" enabled={true}>
        <button
          type="button"
          draggable={true}
          onDragStart={handleDragStart}
          onClick={() => onSelect(session.id)}
          aria-label={conciseTitle}
          aria-current={isActive ? 'page' : undefined}
          style={{
            borderRadius: 'var(--radius-sm, 6px)',
            backgroundColor: isActive ? 'var(--bg-active-accent, rgba(124,146,255,.14))' : 'transparent',
            color: isActive ? 'var(--accent, #7C92FF)' : 'var(--text-secondary, #9B9BA8)',
            transitionDuration: 'var(--motion-fast, 140ms)',
          }}
          className="relative flex h-8 w-8 items-center justify-center cursor-grab active:cursor-grabbing outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
        >
          {isActive && (
            <span
              style={{ backgroundColor: 'var(--accent, #7C92FF)' }}
              className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r"
            />
          )}
          <MessageSquare className="h-3.5 w-3.5" />
        </button>
      </Tooltip>
    );
  }

  if (isEditing) {
    return (
      <div
        style={{
          backgroundColor: 'var(--bg-surface, #1C1D24)',
          borderColor: 'var(--border-subtle, #2A2B33)',
          borderRadius: 'var(--radius-sm, 6px)',
        }}
        className="flex items-center gap-1 border px-2 py-1"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          type="text"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSaveRename(e);
            if (e.key === 'Escape') setIsEditing(false);
          }}
          style={{ color: 'var(--text-primary, #EBEBEF)' }}
          className="flex-1 bg-transparent text-xs focus:outline-none"
        />
        <button
          type="button"
          onClick={handleSaveRename}
          aria-label="Confirm rename"
          className="p-0.5 text-emerald-400 hover:bg-white/5 rounded cursor-pointer"
        >
          <Check className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => setIsEditing(false)}
          aria-label="Cancel rename"
          className="p-0.5 text-[var(--text-tertiary,#6A6B76)] hover:text-white rounded cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  }

  const contextMenuItems = [
    {
      label: 'Rename',
      icon: Pencil,
      onClick: () => setIsEditing(true),
    },
    {
      label: 'Duplicate',
      icon: Copy,
      onClick: () => onDuplicate && onDuplicate(session.id),
    },
    ...(onMoveToProject
      ? [
          {
            label: 'Move to Space...',
            icon: FolderInput,
            onClick: () => onMoveToProject(session.id),
          },
        ]
      : []),
    {
      label: 'Archive',
      icon: Archive,
      onClick: () => onArchive && onArchive(session.id),
    },
    {
      divider: true,
    },
    {
      label: 'Delete',
      icon: Trash2,
      danger: true,
      onClick: () => onDelete && onDelete(session.id),
    },
  ];

  return (
    <div
      role="button"
      tabIndex={0}
      draggable={true}
      onDragStart={handleDragStart}
      onClick={() => onSelect(session.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(session.id);
        }
      }}
      aria-current={isActive ? 'page' : undefined}
      title={rawTitle}
      style={{
        borderRadius: 'var(--radius-md, 9px)',
        backgroundColor: isActive ? 'var(--bg-active-accent, rgba(124,146,255,.14))' : 'transparent',
        color: isActive ? 'var(--text-primary, #EBEBEF)' : 'var(--text-secondary, #9B9BA8)',
        transitionDuration: 'var(--motion-fast, 140ms)',
      }}
      className="group relative flex w-full items-center justify-between pl-3 pr-2 py-1.5 text-xs text-left cursor-grab active:cursor-grabbing select-none outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
    >
      {/* 3px Left Accent Bar (Zero layout shift: always reserves position via left absolute) */}
      {isActive && (
        <span
          style={{ backgroundColor: 'var(--accent, #7C92FF)' }}
          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r"
          aria-hidden="true"
        />
      )}

      {/* Truncated concise title */}
      <span className="truncate flex-1 pr-2 tracking-[-0.01em]">
        {conciseTitle}
      </span>

      {/* Three-Dot Menu Trigger (revealed on hover) */}
      <div className="relative shrink-0 flex items-center" ref={triggerRef}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
          aria-label="Session actions"
          aria-expanded={menuOpen}
          aria-haspopup="true"
          style={{
            borderRadius: 'var(--radius-sm, 6px)',
            transitionDuration: 'var(--motion-fast, 140ms)',
          }}
          className={`p-1 text-[var(--text-tertiary,#6A6B76)] hover:bg-[var(--bg-surface-2,#212228)] hover:text-[var(--text-primary,#EBEBEF)] cursor-pointer outline-none ${
            menuOpen ? 'opacity-100 bg-[var(--bg-surface-2,#212228)] text-[var(--text-primary,#EBEBEF)]' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <MoreHorizontal className="h-3 w-3" />
        </button>

        <ContextMenu
          isOpen={menuOpen}
          onClose={() => setMenuOpen(false)}
          items={contextMenuItems}
          align="right"
        />
      </div>
    </div>
  );
}

/**
 * Collapsible Date Group Container
 */
function CollapsibleGroup({
  label,
  count,
  defaultOpen = true,
  children,
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="mb-2.5 last:mb-0 select-none">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        style={{
          color: 'var(--text-tertiary, #6A6B76)',
          transitionDuration: 'var(--motion-fast, 140ms)',
        }}
        className="flex w-full items-center justify-between px-2.5 py-1 text-[11px] font-medium tracking-wider uppercase cursor-pointer hover:text-[var(--text-secondary,#9B9BA8)] outline-none"
      >
        <div className="flex items-center gap-1.5">
          <span>{label}</span>
          <span
            style={{
              backgroundColor: 'var(--bg-surface-2, #212228)',
              borderColor: 'var(--border-subtle, #2A2B33)',
              borderRadius: '4px',
              color: 'var(--text-tertiary, #6A6B76)',
            }}
            className="border px-1 py-0.2 text-[9px] font-mono leading-none"
          >
            {count}
          </span>
        </div>
        <ChevronDown
          className={`h-3 w-3 transition-transform duration-[var(--motion-fast,140ms)] ${
            isOpen ? 'rotate-0' : '-rotate-90'
          }`}
        />
      </button>

      {isOpen && <div className="mt-0.5 space-y-0.5 px-1">{children}</div>}
    </div>
  );
}

/**
 * SessionGroup Component
 * Renders sessions grouped by Today / Yesterday / Previous 7 Days / Older.
 * Includes in-place search / filter and drag & drop support.
 */
export function SessionGroup({
  sessions = [],
  activeChatId = null,
  isCollapsed = false,
  isLoading = false,
  onSelectChat,
  onNewChat,
  onRenameChat,
  onDuplicateChat,
  onArchiveChat,
  onDeleteChat,
  onMoveToProject,
}) {
  const [filterQuery, setFilterQuery] = useState('');

  const visibleSessions = useMemo(() => {
    return sessions.filter((s) => !s.isArchived);
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    if (!filterQuery.trim()) return visibleSessions;
    const q = filterQuery.toLowerCase().trim();
    return visibleSessions.filter((s) => {
      const title = (s.title || s.rawPrompt || '').toLowerCase();
      return title.includes(q);
    });
  }, [visibleSessions, filterQuery]);

  const grouped = useMemo(() => {
    return groupSessionsByDate(filteredSessions);
  }, [filteredSessions]);

  if (isCollapsed) {
    return (
      <div className="flex flex-col items-center gap-1 py-1">
        {isLoading ? (
          <div
            style={{ backgroundColor: 'var(--bg-surface-2, #212228)' }}
            className="h-7 w-7 rounded animate-pulse"
          />
        ) : (
          visibleSessions.slice(0, 10).map((session) => (
            <SessionItem
              key={session.id}
              session={session}
              isActive={activeChatId === session.id}
              isCollapsed={true}
              onSelect={onSelectChat}
              onRename={onRenameChat}
              onDuplicate={onDuplicateChat}
              onArchive={onArchiveChat}
              onDelete={onDeleteChat}
              onMoveToProject={onMoveToProject}
            />
          ))
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-1.5 px-2 py-2 select-none">
        <div
          style={{ backgroundColor: 'var(--bg-surface-2, #212228)' }}
          className="h-3 w-16 rounded animate-pulse"
        />
        <div
          style={{ backgroundColor: 'var(--bg-surface-2, #212228)' }}
          className="h-7 w-full rounded animate-pulse"
        />
        <div
          style={{ backgroundColor: 'var(--bg-surface-2, #212228)' }}
          className="h-7 w-3/4 rounded animate-pulse"
        />
      </div>
    );
  }

  if (visibleSessions.length === 0) {
    return (
      <div
        style={{
          backgroundColor: 'var(--bg-surface, #1C1D24)',
          borderColor: 'var(--border-subtle, #2A2B33)',
          borderRadius: 'var(--radius-md, 9px)',
        }}
        className="border px-3 py-4 text-center mx-2 my-2 select-none"
      >
        <p style={{ color: 'var(--text-secondary, #9B9BA8)' }} className="text-xs">
          Start a new research session
        </p>
        <button
          type="button"
          onClick={onNewChat}
          style={{
            backgroundColor: 'var(--bg-surface-2, #212228)',
            borderColor: 'var(--border-subtle, #2A2B33)',
            borderRadius: 'var(--radius-sm, 6px)',
            color: 'var(--text-primary, #EBEBEF)',
          }}
          className="mt-2.5 inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs cursor-pointer hover:bg-[var(--bg-hover,#26272F)]"
        >
          <Plus className="h-3 w-3 text-[var(--accent,#7C92FF)]" />
          <span>New Research</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2 py-1">
      {/* In-place Sessions Search / Filter Header */}
      <div className="px-2 pb-1">
        <div
          style={{
            backgroundColor: 'var(--bg-surface, #1C1D24)',
            borderColor: 'var(--border-subtle, #2A2B33)',
            borderRadius: 'var(--radius-sm, 6px)',
          }}
          className="flex items-center gap-1.5 border px-2 py-1 text-xs"
        >
          <Search className="h-3 w-3 text-[var(--text-tertiary,#6A6B76)] shrink-0" />
          <input
            type="text"
            placeholder="Filter sessions..."
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            className="w-full bg-transparent text-xs text-[var(--text-primary,#EBEBEF)] placeholder-[var(--text-tertiary,#6A6B76)] focus:outline-none"
          />
          {filterQuery && (
            <button
              type="button"
              onClick={() => setFilterQuery('')}
              aria-label="Clear filter"
              className="text-[var(--text-tertiary,#6A6B76)] hover:text-white cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Filtered empty state */}
      {filteredSessions.length === 0 && filterQuery ? (
        <div className="px-3 py-3 text-center">
          <p style={{ color: 'var(--text-tertiary, #6A6B76)' }} className="text-xs">
            No sessions matching "{filterQuery}"
          </p>
          <button
            type="button"
            onClick={() => setFilterQuery('')}
            className="mt-1 text-xs text-[var(--accent,#7C92FF)] hover:underline cursor-pointer"
          >
            Clear filter
          </button>
        </div>
      ) : (
        /* Render grouped sessions */
        grouped.map((group, idx) => (
          <CollapsibleGroup
            key={group.id}
            label={group.label}
            count={group.items.length}
            defaultOpen={idx < 3}
          >
            {group.items.map((session) => (
              <SessionItem
                key={session.id}
                session={session}
                isActive={activeChatId === session.id}
                isCollapsed={false}
                onSelect={onSelectChat}
                onRename={onRenameChat}
                onDuplicate={onDuplicateChat}
                onArchive={onArchiveChat}
                onDelete={onDeleteChat}
                onMoveToProject={onMoveToProject}
              />
            ))}
          </CollapsibleGroup>
        ))
      )}
    </div>
  );
}

export default SessionGroup;
