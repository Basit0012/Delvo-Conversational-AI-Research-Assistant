import React, { useState, useRef, useEffect, useId } from 'react';

/**
 * Reusable Tooltip Component
 * - Shows on hover/focus after ~300ms delay
 * - Flat surfaces only (no gradients, no box-shadows)
 * - Controlled via `enabled` prop (e.g. only active when sidebar is collapsed, or always active for icon buttons)
 * - Accessible with aria-describedby and role="tooltip"
 */
export function Tooltip({
  children,
  content,
  shortcut,
  side = 'right',
  delay = 300,
  enabled = true,
}) {
  const [isVisible, setIsVisible] = useState(false);
  const timeoutRef = useRef(null);
  const tooltipId = useId();

  const handleMouseEnter = () => {
    if (!enabled || !content) return;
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

  if (!enabled || !content) {
    return children;
  }

  const sideClasses = {
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  };

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleMouseEnter}
      onBlur={handleMouseLeave}
      aria-describedby={isVisible ? tooltipId : undefined}
    >
      {children}

      {isVisible && (
        <div
          id={tooltipId}
          role="tooltip"
          style={{
            backgroundColor: 'var(--bg-surface-2, #212228)',
            borderColor: 'var(--border-subtle, #2A2B33)',
            color: 'var(--text-primary, #EBEBEF)',
            borderRadius: 'var(--radius-sm, 6px)',
            transitionDuration: 'var(--motion-fast, 140ms)',
          }}
          className={`pointer-events-none absolute z-[100] flex items-center gap-1.5 whitespace-nowrap border px-2 py-1 text-xs font-normal select-none ${sideClasses[side] || sideClasses.right}`}
        >
          <span>{content}</span>
          {shortcut && (
            <kbd
              style={{
                color: 'var(--text-tertiary, #6A6B76)',
                backgroundColor: 'var(--bg-canvas, #16171C)',
                borderColor: 'var(--border-subtle, #2A2B33)',
                borderRadius: '4px',
              }}
              className="border px-1 py-0.5 text-[10px] font-mono leading-none"
            >
              {shortcut}
            </kbd>
          )}
        </div>
      )}
    </div>
  );
}

export default Tooltip;
