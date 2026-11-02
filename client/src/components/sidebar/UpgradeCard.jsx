import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import Tooltip from './Tooltip';
import SidebarUpgradeModal from './SidebarUpgradeModal';

/**
 * UpgradeCard Component
 * Plain bordered row, no gradient, no drop shadow, subtle hover only.
 * In collapsed state: hidden text and replaced by a single icon button with tooltip.
 */
export function UpgradeCard({
  isCollapsed = false,
  userPlan = 'Free plan',
}) {
  const [modalOpen, setModalOpen] = useState(false);

  if (isCollapsed) {
    return (
      <>
        <Tooltip content="Upgrade plan" side="right" enabled={true}>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            aria-label="Upgrade plan"
            style={{
              backgroundColor: 'var(--bg-surface, #1C1D24)',
              borderColor: 'var(--border-subtle, #2A2B33)',
              borderRadius: 'var(--radius-sm, 6px)',
              color: 'var(--accent, #7C92FF)',
              transitionDuration: 'var(--motion-fast, 140ms)',
            }}
            className="flex h-8 w-8 items-center justify-center border cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:border-[var(--accent,#7C92FF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
          >
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </Tooltip>

        <SidebarUpgradeModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        aria-label="Upgrade to Pro"
        style={{
          backgroundColor: 'var(--bg-surface, #1C1D24)',
          borderColor: 'var(--border-subtle, #2A2B33)',
          borderRadius: 'var(--radius-md, 9px)',
          color: 'var(--text-primary, #EBEBEF)',
          transitionDuration: 'var(--motion-fast, 140ms)',
        }}
        className="flex w-full items-center justify-between border px-2.5 py-1.5 text-xs cursor-pointer select-none outline-none hover:bg-[var(--bg-hover,#26272F)] hover:border-[var(--border-subtle,#2A2B33)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
      >
        <span className="flex items-center gap-2">
          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--accent,#7C92FF)]" />
          <span className="font-medium">Upgrade Plan</span>
        </span>
        <span
          style={{
            backgroundColor: 'var(--bg-surface-2, #212228)',
            borderColor: 'var(--border-subtle, #2A2B33)',
            borderRadius: '4px',
            color: 'var(--text-secondary, #9B9BA8)',
          }}
          className="border px-1.5 py-0.5 text-[10px] font-mono leading-none"
        >
          {userPlan}
        </span>
      </button>

      <SidebarUpgradeModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}

export default UpgradeCard;
