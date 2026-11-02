import React, { useState, useRef, useEffect } from 'react';
import { cn } from '../../lib/utils';

/**
 * Delvo Tooltip Component
 * Provides clean, fast (120ms) hover tooltips with optional keyboard shortcut hints.
 * Fully accessible and optical alignment friendly.
 */
export function SidebarTooltip({
  children,
  content,
  shortcut,
  side = 'right',
  delay = 120,
  disabled = false,
  className = '',
}) {
  const [isVisible, setIsVisible] = useState(false);
  const timeoutRef = useRef(null);

  const handleMouseEnter = () => {
    if (disabled || !content) return;
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setIsVisible(true);
    }, delay);
  };

  const handleMouseLeave = () => {
    clearTimeout(timeoutRef.current);
    setIsVisible(false);
  };

  useEffect(() => {
    return () => clearTimeout(timeoutRef.current);
  }, []);

  if (disabled || !content) {
    return children;
  }

  // Position style classes
  const sidePositions = {
    right: 'left-full top-1/2 -translate-y-1/2 ml-2.5',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2.5',
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  };

  return (
    <div
      className="relative flex items-center"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleMouseEnter}
      onBlur={handleMouseLeave}
    >
      {children}

      {isVisible && (
        <div
          role="tooltip"
          className={cn(
            'pointer-events-none absolute z-[100] flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#1f1f1f] border border-white/10 px-2.5 py-1 text-[11px] font-medium text-neutral-200 shadow-xl backdrop-blur-md transition-all duration-150 animate-in fade-in zoom-in-95',
            sidePositions[side] || sidePositions.right,
            className
          )}
        >
          <span>{content}</span>
          {shortcut && (
            <kbd className="rounded bg-white/10 px-1 py-0.5 text-[9px] font-mono font-medium text-neutral-400">
              {shortcut}
            </kbd>
          )}
        </div>
      )}
    </div>
  );
}

export default SidebarTooltip;
