import React from 'react';
import { X, Check, Zap, Sparkles, Shield, Compass } from 'lucide-react';

/**
 * Clean, non-intrusive Upgrade Modal showcasing Delvo Pro capabilities
 */
export function SidebarUpgradeModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-[#161616] border border-white/10 p-6 shadow-2xl animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-neutral-400 hover:bg-white/10 hover:text-white transition-colors"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 border border-sky-400/20 text-sky-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-white tracking-tight">Delvo Pro Research</h3>
            <p className="text-xs text-neutral-400">Deep autonomous reasoning & live web synthesis</p>
          </div>
        </div>

        {/* Feature List */}
        <div className="space-y-3 my-5 py-4 border-y border-white/5">
          <div className="flex items-start gap-3">
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 mt-0.5">
              <Check className="h-3 w-3" />
            </div>
            <div>
              <p className="text-xs font-medium text-neutral-200">Unlimited Autonomous Research Queries</p>
              <p className="text-[11px] text-neutral-400">Multi-step deep search across academic papers and live sources.</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 mt-0.5">
              <Check className="h-3 w-3" />
            </div>
            <div>
              <p className="text-xs font-medium text-neutral-200">Interactive Computer & Artifacts Workspace</p>
              <p className="text-[11px] text-neutral-400">Live code preview, markdown exports, and split-screen document canvas.</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 mt-0.5">
              <Check className="h-3 w-3" />
            </div>
            <div>
              <p className="text-xs font-medium text-neutral-200">Advanced Project Spaces & File Grounding</p>
              <p className="text-[11px] text-neutral-400">Organize multi-session research and upload custom reference corpora.</p>
            </div>
          </div>
        </div>

        {/* Pricing / Action */}
        <div className="flex items-center justify-between pt-2">
          <div>
            <p className="text-lg font-bold text-white tracking-tight">$20 <span className="text-xs font-normal text-neutral-400">/ month</span></p>
            <p className="text-[11px] text-neutral-400">Cancel anytime. 14-day free trial.</p>
          </div>

          <button
            type="button"
            onClick={() => {
              alert('Redirecting to checkout...');
              onClose();
            }}
            className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-neutral-200 active:scale-[0.98] transition-all shadow-md"
          >
            Upgrade to Pro
          </button>
        </div>
      </div>
    </div>
  );
}

export default SidebarUpgradeModal;
