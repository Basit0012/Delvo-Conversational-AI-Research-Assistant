import React, { useState, useRef } from 'react';
import {
  Bell,
  LogOut,
  Moon,
  Sun,
  Settings,
  User,
  Command,
  X,
} from 'lucide-react';
import Tooltip from './Tooltip';
import ContextMenu from './ContextMenu';
import { useAuth } from '../../context/useAuth';
import { useTheme } from '../../context/ThemeContext';

/**
 * Keyboard Shortcuts Helper Modal
 */
function ShortcutsModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  const isMac = typeof window !== 'undefined' && navigator.platform?.toUpperCase().indexOf('MAC') >= 0;
  const modKey = isMac ? '⌘' : 'Ctrl';

  const shortcuts = [
    { key: `${modKey}+K`, desc: 'Search & Command Palette' },
    { key: `${modKey}+B`, desc: 'Toggle Sidebar Expand/Collapse' },
    { key: '⌥+N', desc: 'Create New Research Session' },
    { key: 'Esc', desc: 'Close dialogs & search' },
  ];

  return (
    <div
      className="fixed inset-0 z-[250] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: 'var(--bg-surface, #1C1D24)',
          borderColor: 'var(--border-subtle, #2A2B33)',
          borderRadius: 'var(--radius-lg, 12px)',
        }}
        className="w-full max-w-sm border p-4 shadow-xl select-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle,#2A2B33)]">
          <div className="flex items-center gap-2">
            <Command className="h-4 w-4 text-[var(--accent,#7C92FF)]" />
            <h3 className="text-xs font-semibold text-[var(--text-primary,#EBEBEF)]">Keyboard Shortcuts</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[var(--text-tertiary,#6A6B76)] hover:text-white rounded"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="divide-y divide-[var(--border-subtle,#2A2B33)] pt-2">
          {shortcuts.map((s, idx) => (
            <div key={idx} className="flex items-center justify-between py-2 text-xs">
              <span className="text-[var(--text-secondary,#9B9BA8)]">{s.desc}</span>
              <kbd
                style={{
                  backgroundColor: 'var(--bg-surface-2, #212228)',
                  borderColor: 'var(--border-subtle, #2A2B33)',
                  color: 'var(--text-primary, #EBEBEF)',
                }}
                className="border px-1.5 py-0.5 rounded font-mono text-[10px]"
              >
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * AccountFooter Component
 * Flat surface user account row with avatar, plan info, notification indicator,
 * and account dropdown menu (Account, Settings, Theme, Keyboard shortcuts, Log out).
 */
export function AccountFooter({
  userName,
  userPlan = 'Free plan',
  userAvatarUrl,
  isCollapsed = false,
}) {
  const auth = useAuth();
  const currentUser = auth?.user;
  const logout = auth?.logout;

  let themeContext = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    themeContext = useTheme();
  } catch {
    // Graceful fallback if theme provider isn't wrapped
  }

  const [menuOpen, setMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [hasNotifications, setHasNotifications] = useState(true);
  const triggerRef = useRef(null);

  const displayName = userName || currentUser?.username || 'Abdul Basit';
  const displayEmail = currentUser?.email || 'basit@delvo.ai';
  const initial = displayName.charAt(0).toUpperCase();

  const accountMenuItems = [
    {
      label: 'Account Profile',
      icon: User,
      onClick: () => {
        // Open account profile
      },
    },
    {
      label: 'Settings',
      icon: Settings,
      onClick: () => {
        // Settings handler
      },
    },
    ...(themeContext
      ? [
          {
            label: `Theme: ${themeContext.theme === 'dark' ? 'Dark' : 'Light'}`,
            icon: themeContext.theme === 'dark' ? Moon : Sun,
            onClick: themeContext.toggleTheme,
          },
        ]
      : []),
    {
      label: 'Keyboard Shortcuts',
      icon: Command,
      onClick: () => setShortcutsOpen(true),
    },
    {
      divider: true,
    },
    {
      label: 'Log out',
      icon: LogOut,
      danger: true,
      onClick: logout,
    },
  ];

  if (isCollapsed) {
    return (
      <>
        <div className="relative flex flex-col items-center gap-1.5 p-2 pb-3" ref={triggerRef}>
          <Tooltip content={displayName} side="right" enabled={true}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="User account options"
              aria-expanded={menuOpen}
              aria-haspopup="true"
              style={{
                backgroundColor: 'var(--bg-surface-2, #212228)',
                borderColor: 'var(--border-subtle, #2A2B33)',
                borderRadius: 'var(--radius-sm, 6px)',
                color: 'var(--text-primary, #EBEBEF)',
                transitionDuration: 'var(--motion-fast, 140ms)',
              }}
              className="relative flex h-8 w-8 items-center justify-center border text-xs font-semibold cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
            >
              {userAvatarUrl ? (
                <img src={userAvatarUrl} alt={displayName} className="h-full w-full rounded object-cover" />
              ) : (
                <span>{initial}</span>
              )}
              {hasNotifications && (
                <span
                  style={{ backgroundColor: 'var(--accent, #7C92FF)' }}
                  className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-[var(--bg-canvas,#16171C)]"
                />
              )}
            </button>
          </Tooltip>

          <ContextMenu
            isOpen={menuOpen}
            onClose={() => setMenuOpen(false)}
            items={accountMenuItems}
            align="left"
            placement="top"
            className="mb-1.5 ml-1"
          />
        </div>

        <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      </>
    );
  }

  return (
    <>
      <div
        style={{ borderColor: 'var(--border-subtle, #2A2B33)' }}
        className="relative border-t px-2.5 py-2.5 select-none"
        ref={triggerRef}
      >
        <div className="flex items-center justify-between">
          {/* User Card Trigger */}
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="User account options"
            aria-expanded={menuOpen}
            aria-haspopup="true"
            style={{
              borderRadius: 'var(--radius-sm, 6px)',
              transitionDuration: 'var(--motion-fast, 140ms)',
            }}
            className="flex items-center gap-2.5 min-w-0 flex-1 p-1 text-left cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
          >
            {/* Avatar (Flat, no glow, no shadow) */}
            <div
              style={{
                backgroundColor: 'var(--bg-surface-2, #212228)',
                borderColor: 'var(--border-subtle, #2A2B33)',
                borderRadius: 'var(--radius-sm, 6px)',
                color: 'var(--text-primary, #EBEBEF)',
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center border text-xs font-semibold"
            >
              {userAvatarUrl ? (
                <img src={userAvatarUrl} alt={displayName} className="h-full w-full rounded object-cover" />
              ) : (
                <span>{initial}</span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p
                style={{ color: 'var(--text-primary, #EBEBEF)' }}
                className="truncate text-xs font-medium leading-tight"
              >
                {displayName}
              </p>
              <p
                style={{ color: 'var(--text-tertiary, #6A6B76)' }}
                className="truncate text-[11px] leading-tight"
              >
                {userPlan}
              </p>
            </div>
          </button>

          {/* Notification Bell */}
          <button
            type="button"
            onClick={() => setHasNotifications(false)}
            aria-label="Notifications"
            style={{
              borderRadius: 'var(--radius-sm, 6px)',
              color: 'var(--text-secondary, #9B9BA8)',
              transitionDuration: 'var(--motion-fast, 140ms)',
            }}
            className="relative p-1.5 hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
          >
            <Bell className="h-3.5 w-3.5" />
            {hasNotifications && (
              <span
                style={{ backgroundColor: 'var(--accent, #7C92FF)' }}
                className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full ring-2 ring-[var(--bg-surface,#1C1D24)]"
              />
            )}
          </button>
        </div>

        <ContextMenu
          isOpen={menuOpen}
          onClose={() => setMenuOpen(false)}
          items={accountMenuItems}
          align="left"
          placement="top"
          className="mb-1 left-2 right-2 min-w-0"
        />
      </div>

      <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </>
  );
}

export default AccountFooter;
