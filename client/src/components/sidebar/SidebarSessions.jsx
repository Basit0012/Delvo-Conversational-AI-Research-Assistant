import React, { useState, useMemo } from 'react';
import { ChevronDown, Plus, Sparkles, FolderArchive } from 'lucide-react';
import { cn } from '../../lib/utils';
import { groupSessionsByDate } from './sidebarUtils';
import SidebarSessionItem from './SidebarSessionItem';

/**
 * Collapsible Date Section
 */
function DateGroupSection({
  label,
  count,
  defaultOpen = true,
  children,
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="mb-3 last:mb-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-2 py-1 text-[11px] font-medium tracking-wider text-neutral-400 hover:text-neutral-200 transition-colors uppercase select-none group"
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-1.5">
          <span>{label}</span>
          <span className="rounded-full bg-white/5 px-1.5 py-0.2 text-[10px] font-mono text-neutral-400 group-hover:text-neutral-300">
            {count}
          </span>
        </div>
        <ChevronDown
          className={cn(
            'h-3 w-3 text-neutral-400 group-hover:text-neutral-300 transition-transform duration-150',
            isOpen ? 'rotate-0' : '-rotate-90'
          )}
        />
      </button>
      {isOpen && <div className="mt-1 space-y-0.5">{children}</div>}
    </div>
  );
}

/**
 * Loading Skeleton for Sessions
 */
function SessionSkeleton() {
  return (
    <div className="space-y-2 px-2 py-2">
      <div className="h-3 w-16 bg-white/5 rounded animate-pulse" />
      <div className="h-7 w-full bg-white/5 rounded-lg animate-pulse" />
      <div className="h-7 w-4/5 bg-white/5 rounded-lg animate-pulse" />
      <div className="h-3 w-20 bg-white/5 rounded animate-pulse mt-3" />
      <div className="h-7 w-full bg-white/5 rounded-lg animate-pulse" />
    </div>
  );
}

/**
 * SidebarSessions Component
 * Organizes research conversations by date groups with inline search filtering,
 * action menus, and empty/loading states.
 */
export function SidebarSessions({
  sessions = [],
  activeChatId = null,
  isCollapsed = false,
  searchQuery = '',
  isLoading = false,
  onSelectChat,
  onNewChat,
  onRenameChat,
  onDuplicateChat,
  onArchiveChat,
  onDeleteChat,
}) {
  const [showArchived, setShowArchived] = useState(false);

  // Filter sessions by search query and archive state
  const visibleSessions = useMemo(() => {
    let list = sessions;

    // Filter out archived unless viewing archive
    list = list.filter((s) => (showArchived ? s.isArchived : !s.isArchived));

    if (!searchQuery.trim()) return list;

    const q = searchQuery.toLowerCase().trim();
    return list.filter((s) => {
      const title = (s.title || '').toLowerCase();
      const rawPrompt = (s.rawPrompt || '').toLowerCase();
      return title.includes(q) || rawPrompt.includes(q);
    });
  }, [sessions, searchQuery, showArchived]);

  // Group by Today, Yesterday, Previous 7 Days, etc.
  const groupedSessions = useMemo(() => {
    return groupSessionsByDate(visibleSessions);
  }, [visibleSessions]);

  // If collapsed mode: render compact vertical icon rail
  if (isCollapsed) {
    return (
      <div className="flex flex-col items-center gap-1 py-2">
        {isLoading ? (
          <div className="h-6 w-6 rounded bg-white/10 animate-pulse" />
        ) : (
          visibleSessions.slice(0, 10).map((session) => (
            <SidebarSessionItem
              key={session.id}
              session={session}
              isActive={activeChatId === session.id}
              isCollapsed={true}
              onSelect={onSelectChat}
              onRename={onRenameChat}
              onDuplicate={onDuplicateChat}
              onArchive={onArchiveChat}
              onDelete={onDeleteChat}
            />
          ))
        )}
      </div>
    );
  }

  // Loading skeleton
  if (isLoading) {
    return <SessionSkeleton />;
  }

  // Empty state: search with no results
  if (searchQuery.trim() && visibleSessions.length === 0) {
    return (
      <div className="px-3 py-6 text-center">
        <p className="text-xs text-neutral-400 font-medium">No matching research found</p>
        <p className="text-[11px] text-neutral-400 mt-1">Try searching another topic or prompt</p>
      </div>
    );
  }

  // Empty state: no sessions at all
  if (sessions.length === 0) {
    return (
      <div className="px-3 py-8 text-center rounded-xl bg-white/[0.02] border border-white/5 mx-2 my-2">
        <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400 mb-2.5">
          <Sparkles className="h-4 w-4" />
        </div>
        <p className="text-xs font-medium text-neutral-300">Start a new research session</p>
        <p className="text-[11px] text-neutral-400 mt-1 max-w-[190px] mx-auto">
          Explore topics, synthesize papers, and analyze web data.
        </p>
        <button
          type="button"
          onClick={onNewChat}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-medium text-white transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Research</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 px-1 py-1">
      {groupedSessions.map((group, index) => (
        <DateGroupSection
          key={group.id}
          label={group.label}
          count={group.items.length}
          defaultOpen={index < 2} // Today and Yesterday open by default
        >
          {group.items.map((session) => (
            <SidebarSessionItem
              key={session.id}
              session={session}
              isActive={activeChatId === session.id}
              isCollapsed={false}
              onSelect={onSelectChat}
              onRename={onRenameChat}
              onDuplicate={onDuplicateChat}
              onArchive={onArchiveChat}
              onDelete={onDeleteChat}
            />
          ))}
        </DateGroupSection>
      ))}

      {/* Archive toggle button */}
      <div className="pt-2 px-2 border-t border-white/5">
        <button
          type="button"
          onClick={() => setShowArchived((prev) => !prev)}
          className="flex w-full items-center justify-between text-[11px] text-neutral-400 hover:text-neutral-200 transition-colors py-1"
        >
          <span className="flex items-center gap-1.5">
            <FolderArchive className="h-3.5 w-3.5" />
            <span>{showArchived ? 'Hide Archived' : 'View Archived'}</span>
          </span>
          {showArchived && (
            <span className="text-[10px] text-sky-400 font-mono">Active</span>
          )}
        </button>
      </div>
    </div>
  );
}

export default SidebarSessions;
