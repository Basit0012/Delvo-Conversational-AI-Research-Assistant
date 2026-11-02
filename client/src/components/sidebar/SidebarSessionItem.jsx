import React, { useState, useRef, useEffect } from 'react';
import {
  MoreHorizontal,
  Pencil,
  Copy,
  Archive,
  Trash2,
  Check,
  X,
  MessageSquare,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { summarizeSessionTitle } from './sidebarUtils';
import SidebarTooltip from './SidebarTooltip';

/**
 * Individual Research Session Item
 * Features:
 * - Intelligent concise title summarization
 * - Subtle, high-contrast active state with 150ms transition
 * - Three-dot action menu (Rename, Archive, Duplicate, Delete)
 * - Inline edit mode
 * - HTML5 drag-and-drop support
 * - Full keyboard navigation and tooltips
 */
export function SidebarSessionItem({
  session,
  isActive = false,
  isCollapsed = false,
  onSelect,
  onRename,
  onDuplicate,
  onArchive,
  onDelete,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const inputRef = useRef(null);

  const rawTitle = session.title || 'Untitled Session';
  const conciseTitle = summarizeSessionTitle(rawTitle);

  // Close menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [menuOpen]);

  // Focus input on edit mode
  useEffect(() => {
    if (isEditing) {
      setEditTitle(rawTitle);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isEditing, rawTitle]);

  const handleStartRename = (e) => {
    e.stopPropagation();
    setMenuOpen(false);
    setIsEditing(true);
  };

  const handleSaveRename = (e) => {
    e?.stopPropagation();
    if (editTitle.trim() && editTitle.trim() !== rawTitle) {
      if (onRename) onRename(session.id, editTitle.trim());
    }
    setIsEditing(false);
  };

  const handleCancelRename = (e) => {
    e?.stopPropagation();
    setIsEditing(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleSaveRename(e);
    } else if (e.key === 'Escape') {
      handleCancelRename(e);
    }
  };

  const handleDragStart = (e) => {
    e.dataTransfer.setData('text/plain', session.id);
    e.dataTransfer.setData('application/json', JSON.stringify({ id: session.id, title: rawTitle }));
    e.dataTransfer.effectAllowed = 'move';
  };

  // Render Collapsed State (compact icon/dot indicator with tooltip)
  if (isCollapsed) {
    return (
      <SidebarTooltip
        content={conciseTitle}
        shortcut={isActive ? 'Active' : undefined}
        side="right"
      >
        <button
          type="button"
          onClick={() => onSelect(session.id)}
          className={cn(
            'group relative flex h-9 w-9 items-center justify-center rounded-lg transition-all duration-150',
            isActive
              ? 'bg-white/10 text-white font-medium ring-1 ring-white/15'
              : 'text-neutral-400 hover:bg-white/5 hover:text-white'
          )}
          aria-label={conciseTitle}
          aria-current={isActive ? 'page' : undefined}
        >
          {isActive && (
            <span className="absolute left-0.5 top-2.5 bottom-2.5 w-1 rounded-r bg-sky-400 shadow-sm" />
          )}
          <MessageSquare className="h-4 w-4" />
        </button>
      </SidebarTooltip>
    );
  }

  // Inline rename mode
  if (isEditing) {
    return (
      <div
        className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1.5 border border-white/20"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          type="text"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          className="flex-1 bg-transparent text-[13px] text-white focus:outline-none placeholder-neutral-500"
          placeholder="Session title..."
        />
        <button
          type="button"
          onClick={handleSaveRename}
          className="p-1 rounded text-emerald-400 hover:bg-emerald-400/10 transition-colors"
          title="Save title"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleCancelRename}
          className="p-1 rounded text-neutral-400 hover:bg-white/10 transition-colors"
          title="Cancel"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onClick={() => onSelect(session.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(session.id);
        }
      }}
      role="button"
      tabIndex={0}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'group relative flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-all duration-150 cursor-pointer select-none outline-none',
        'focus-visible:ring-1 focus-visible:ring-sky-400/50',
        isActive
          ? 'bg-white/[0.08] text-white font-medium shadow-sm'
          : 'text-neutral-300 hover:bg-white/[0.04] hover:text-white'
      )}
      title={rawTitle}
    >
      {/* Active Left Indicator Bar */}
      {isActive && (
        <span
          className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-sky-400 transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Session Title (Intelligently Summarized with full title tooltip fallback) */}
      <div className="flex items-center gap-2 min-w-0 flex-1 pr-1">
        <span className="truncate tracking-[-0.01em]">{conciseTitle}</span>
      </div>

      {/* Three-Dot Action Menu Trigger */}
      <div className="relative shrink-0 flex items-center" ref={menuRef}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((prev) => !prev)}
          }
          className={cn(
            'p-1 rounded-md transition-all duration-150',
            menuOpen
              ? 'bg-white/15 text-white opacity-100'
              : 'opacity-0 group-hover:opacity-100 text-neutral-400 hover:bg-white/10 hover:text-white'
          )}
          title="Session options"
          aria-label="Session options"
          aria-haspopup="true"
          aria-expanded={menuOpen}
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>

        {/* Dropdown Action Popover */}
        {menuOpen && (
          <div
            className="absolute right-0 top-full mt-1 w-38 rounded-lg bg-[#1a1a1a] border border-white/10 p-1 shadow-2xl z-[120] animate-in fade-in zoom-in-95 backdrop-blur-md"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={handleStartRename}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-neutral-200 hover:bg-white/10 hover:text-white transition-colors"
            >
              <Pencil className="h-3.5 w-3.5 text-neutral-400" />
              <span>Rename</span>
            </button>

            {onDuplicate && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDuplicate(session.id);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-neutral-200 hover:bg-white/10 hover:text-white transition-colors"
              >
                <Copy className="h-3.5 w-3.5 text-neutral-400" />
                <span>Duplicate</span>
              </button>
            )}

            {onArchive && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onArchive(session.id);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-neutral-200 hover:bg-white/10 hover:text-white transition-colors"
              >
                <Archive className="h-3.5 w-3.5 text-neutral-400" />
                <span>Archive</span>
              </button>
            )}

            {onDelete && (
              <div className="pt-1 mt-1 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(session.id);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-500/15 hover:text-red-300 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default SidebarSessionItem;
