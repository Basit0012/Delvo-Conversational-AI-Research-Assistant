import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { X } from 'lucide-react';
import {
  getStoredSidebarCollapsed,
  setStoredSidebarCollapsed,
} from './sidebarUtils';
import SidebarHeader from './SidebarHeader';
import SearchTrigger from './SearchTrigger';
import CommandPalette from './CommandPalette';
import PrimaryNav from './PrimaryNav';
import ProjectList from './ProjectList';
import SessionGroup from './SessionGroup';
import UpgradeCard from './UpgradeCard';
import AccountFooter from './AccountFooter';

/**
 * Production-ready Delvo Research Sidebar
 * - Minimal, functional, flat surfaces only (no gradients, no drop shadows)
 * - Design tokens strictly applied: --bg-canvas, --bg-surface, --accent, etc.
 * - Manages expanded / collapsed state with localStorage persistence
 * - MobileDrawer: below 880px viewport, becomes fixed overlay sliding in at 230ms
 * - Global CommandPalette (Ctrl/Cmd+K)
 */
export function Sidebar({
  brandName = 'Delvo Research',
  sessions,
  chats = [],
  activeChatId = null,
  userName,
  userPlan = 'Free plan',
  userAvatarUrl,
  onNewChat,
  onSelectChat,
  onSelectSession,
  onRenameChat,
  onDuplicateChat,
  onArchiveChat,
  onDeleteChat,
  isLoading = false,
  className = '',
  // Mobile drawer support props
  isMobileOpen = false,
  onMobileClose,
}) {
  const [isCollapsed, setIsCollapsed] = useState(getStoredSidebarCollapsed);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [activeNav, setActiveNav] = useState(null);
  const [activeProjectId, setActiveProjectId] = useState(null);

  // Normalize session list
  const sessionList = useMemo(() => {
    if (sessions && Array.isArray(sessions)) {
      return sessions;
    }
    return (chats || []).map((chat) => ({
      id: chat._id || chat.id,
      title: chat.title || 'Untitled Session',
      rawPrompt: chat.rawPrompt || '',
      createdAt: chat.createdAt,
      updatedAt: chat.updatedAt,
      isArchived: Boolean(chat.isArchived),
      projectId: chat.projectId || null,
    }));
  }, [sessions, chats]);

  const handleSelectSession = useCallback(
    (id) => {
      if (onSelectSession) onSelectSession(id);
      if (onSelectChat) onSelectChat(id);
      if (onMobileClose) onMobileClose();
    },
    [onSelectSession, onSelectChat, onMobileClose]
  );

  const handleToggleCollapse = useCallback(() => {
    setIsCollapsed((prev) => {
      const next = !prev;
      setStoredSidebarCollapsed(next);
      return next;
    });
  }, []);

  // Global Keyboard shortcuts: Cmd/Ctrl+B (sidebar) and Cmd/Ctrl+K (command palette)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      if (isCmdOrCtrl && (e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        handleToggleCollapse();
      } else if (isCmdOrCtrl && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleToggleCollapse]);

  return (
    <>
      {/* Mobile Backdrop Overlay (below 880px viewport) */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-[140] bg-black/60 backdrop-blur-sm min-[880px]:hidden transition-opacity duration-[var(--motion-base,230ms)]"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Shell */}
      <aside
        style={{
          backgroundColor: 'var(--bg-canvas, #16171C)',
          borderColor: 'var(--border-subtle, #2A2B33)',
          transitionDuration: 'var(--motion-base, 230ms)',
        }}
        className={`flex h-screen flex-col border-r shrink-0 select-none z-[150] min-[880px]:z-20 transition-[width,transform] ease-out ${
          isCollapsed ? 'w-[64px] min-w-[64px]' : 'w-[260px] min-w-[260px]'
        } fixed inset-y-0 left-0 min-[880px]:static ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full min-[880px]:translate-x-0'
        } ${className}`}
      >
        {/* 1. Header with Logo, Search & Collapse Toggle */}
        <SidebarHeader
          brandName={brandName}
          isCollapsed={isCollapsed}
          onToggleCollapse={handleToggleCollapse}
          onOpenSearch={() => setIsCommandPaletteOpen(true)}
        />

        {/* Mobile close button (<880px) */}
        {isMobileOpen && (
          <div className="flex min-[880px]:hidden justify-end px-3 py-1">
            <button
              type="button"
              onClick={onMobileClose}
              aria-label="Close sidebar"
              className="p-1.5 text-[var(--text-secondary,#9B9BA8)] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 2. Primary Nav (New Research CTA, Computer, Artifacts, Customize) */}
        <PrimaryNav
          isCollapsed={isCollapsed}
          activeItem={activeNav}
          onSelectItem={setActiveNav}
          onNewChat={() => {
            if (onNewChat) onNewChat();
            if (onMobileClose) onMobileClose();
          }}
        />

        <div
          style={{ backgroundColor: 'var(--border-subtle, #2A2B33)' }}
          className="mx-2.5 my-1 h-[1px]"
        />

        {/* 3. Scrollable Middle Section: Projects & Sessions */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-1 scrollbar-thin">
          <ProjectList
            activeProjectId={activeProjectId}
            isCollapsed={isCollapsed}
            isLoading={isLoading}
            onSelectProject={setActiveProjectId}
            onDropSession={(sessionId, projectId) => {
              console.log(`Moved session ${sessionId} to project ${projectId}`);
            }}
          />

          <SessionGroup
            sessions={sessionList}
            activeChatId={activeChatId}
            isCollapsed={isCollapsed}
            isLoading={isLoading}
            onSelectChat={handleSelectSession}
            onNewChat={onNewChat}
            onRenameChat={onRenameChat}
            onDuplicateChat={onDuplicateChat}
            onArchiveChat={onArchiveChat}
            onDeleteChat={onDeleteChat}
            onMoveToProject={(sessionId) => {
              setIsCommandPaletteOpen(true);
            }}
          />
        </div>

        {/* 5. Bottom Section: Upgrade Card & Account Footer */}
        <div className="mt-auto">
          <div className="p-2">
            <UpgradeCard isCollapsed={isCollapsed} userPlan={userPlan} />
          </div>

          <AccountFooter
            userName={userName}
            userPlan={userPlan}
            userAvatarUrl={userAvatarUrl}
            isCollapsed={isCollapsed}
          />
        </div>
      </aside>

      {/* Global Command Palette Modal */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        sessions={sessionList}
        onSelectSession={handleSelectSession}
        onSelectProject={setActiveProjectId}
      />
    </>
  );
}

export default Sidebar;
