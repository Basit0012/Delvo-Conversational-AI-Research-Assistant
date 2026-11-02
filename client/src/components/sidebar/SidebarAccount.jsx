import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  LogOut,
  Moon,
  Sun,
  Settings,
  User,
  ArrowUpRight,
  Shield,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/useAuth';
import { useTheme } from '../../context/ThemeContext';
import SidebarTooltip from './SidebarTooltip';
import SidebarUpgradeModal from './SidebarUpgradeModal';

/**
 * SidebarAccount Component
 * Pinned bottom area featuring compact user profile, notification indicator,
 * theme toggle, and refined upgrade CTA.
 */
export function SidebarAccount({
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
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(true);
  const menuRef = useRef(null);

  const displayName = userName || currentUser?.username || 'Abdul Basit';
  const displayEmail = currentUser?.email || 'basit@delvo.ai';
  const initial = displayName.charAt(0).toUpperCase();

  // Close menu on click outside
  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  // Collapsed Mode Footer
  if (isCollapsed) {
    return (
      <div className="flex flex-col items-center gap-2 p-2 border-t border-white/5">
        {/* Upgrade Icon Trigger */}
        <SidebarTooltip content="Upgrade to Pro" side="right">
          <button
            type="button"
            onClick={() => setUpgradeModalOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 border border-white/10 text-neutral-300 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Upgrade plan"
          >
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </SidebarTooltip>

        {/* User Avatar Menu Trigger */}
        <div className="relative" ref={menuRef}>
          <SidebarTooltip content={displayName} side="right">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-amber-600 to-amber-500 text-xs font-semibold text-white ring-1 ring-white/10 hover:ring-white/30 transition-all"
              aria-label="Account menu"
            >
              {userAvatarUrl ? (
                <img src={userAvatarUrl} alt={displayName} className="h-full w-full rounded-full object-cover" />
              ) : (
                <span>{initial}</span>
              )}
            </button>
          </SidebarTooltip>

          {/* Collapsed Menu Popover */}
          {menuOpen && (
            <div className="absolute bottom-0 left-full ml-2 w-52 rounded-xl bg-[#1a1a1a] border border-white/10 p-1.5 shadow-2xl z-[150] animate-in fade-in zoom-in-95 backdrop-blur-md">
              <div className="px-2.5 py-2 border-b border-white/5">
                <p className="text-xs font-semibold text-white truncate">{displayName}</p>
                <p className="text-[11px] text-neutral-400 truncate">{displayEmail}</p>
                <span className="mt-1 inline-block text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-white/10 text-neutral-300">
                  {userPlan}
                </span>
              </div>

              {themeContext && (
                <button
                  type="button"
                  onClick={themeContext.toggleTheme}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-neutral-300 hover:bg-white/10 hover:text-white transition-colors mt-1"
                >
                  <span className="flex items-center gap-2">
                    {themeContext.theme === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                    <span>Theme</span>
                  </span>
                  <span className="text-[10px] text-neutral-400 capitalize">{themeContext.theme}</span>
                </button>
              )}

              {logout && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    logout();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-500/15 hover:text-red-300 transition-colors mt-1"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              )}
            </div>
          )}
        </div>

        <SidebarUpgradeModal isOpen={upgradeModalOpen} onClose={() => setUpgradeModalOpen(false)} />
      </div>
    );
  }

  // Expanded Mode Footer
  return (
    <div className="border-t border-white/5 p-2.5 space-y-2 select-none" ref={menuRef}>
      {/* Subtle Upgrade CTA Pill */}
      <button
        type="button"
        onClick={() => setUpgradeModalOpen(true)}
        className="group flex w-full items-center justify-between rounded-lg bg-white/[0.03] border border-white/10 px-2.5 py-1.5 text-xs text-neutral-300 hover:bg-white/[0.06] hover:border-white/20 hover:text-white transition-all duration-150"
      >
        <span className="flex items-center gap-2">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-sky-500/20 text-sky-400 group-hover:scale-105 transition-transform">
            <ArrowUpRight className="h-2.5 w-2.5" />
          </span>
          <span className="font-medium tracking-tight">Upgrade to Pro</span>
        </span>
        <span className="text-[10px] text-neutral-400 group-hover:text-neutral-300 font-mono">
          Free tier
        </span>
      </button>

      {/* User Info Row */}
      <div className="relative flex items-center justify-between rounded-lg p-1 hover:bg-white/[0.03] transition-colors">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left outline-none"
        >
          {/* Avatar */}
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-amber-600 to-amber-500 text-xs font-semibold text-white ring-1 ring-white/10">
            {userAvatarUrl ? (
              <img src={userAvatarUrl} alt={displayName} className="h-full w-full rounded-full object-cover" />
            ) : (
              <span>{initial}</span>
            )}
          </div>

          {/* Names */}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-neutral-200 leading-tight">
              {displayName}
            </p>
            <p className="truncate text-[11px] text-neutral-400 leading-tight">
              {userPlan}
            </p>
          </div>
        </button>

        {/* Notification Bell */}
        <button
          type="button"
          onClick={() => setHasUnreadNotifications(false)}
          className="relative p-1.5 rounded-md text-neutral-400 hover:bg-white/10 hover:text-white transition-colors"
          title="Notifications"
          aria-label="Notifications"
        >
          <Bell className="h-3.5 w-3.5" />
          {hasUnreadNotifications && (
            <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-sky-400 ring-2 ring-[#121212]" />
          )}
        </button>

        {/* User Options Popover Menu */}
        {menuOpen && (
          <div className="absolute bottom-full left-0 right-0 mb-2 rounded-xl bg-[#1a1a1a] border border-white/10 p-1.5 shadow-2xl z-[150] animate-in fade-in zoom-in-95 backdrop-blur-md">
            <div className="px-2.5 py-2 border-b border-white/5">
              <p className="text-xs font-semibold text-white truncate">{displayName}</p>
              <p className="text-[11px] text-neutral-400 truncate">{displayEmail}</p>
            </div>

            <div className="pt-1 space-y-0.5">
              {themeContext && (
                <button
                  type="button"
                  onClick={themeContext.toggleTheme}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-neutral-300 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <span className="flex items-center gap-2">
                    {themeContext.theme === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                    <span>Theme</span>
                  </span>
                  <span className="text-[10px] text-neutral-400 capitalize">{themeContext.theme}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setUpgradeModalOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-neutral-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                <ArrowUpRight className="h-3.5 w-3.5 text-sky-400" />
                <span>Subscription Plan</span>
              </button>

              {logout && (
                <div className="pt-1 mt-1 border-t border-white/5">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-500/15 hover:text-red-300 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <SidebarUpgradeModal isOpen={upgradeModalOpen} onClose={() => setUpgradeModalOpen(false)} />
    </div>
  );
}

export default SidebarAccount;
