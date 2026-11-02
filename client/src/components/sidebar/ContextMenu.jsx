import React, { useEffect, useRef } from 'react';

/**
 * Reusable ContextMenu component
 * - Positioned near trigger
 * - Flat surfaces only (no gradients, no shadows)
 * - Closes on Escape or click outside
 * - Keyboard accessible with role="menu" and role="menuitem"
 */
export function ContextMenu({
  isOpen,
  onClose,
  items = [],
  align = 'right',
  placement = 'bottom',
  className = '',
}) {
  const menuRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const positionClasses = placement === 'top'
    ? 'bottom-full mb-1.5 top-auto'
    : 'top-full mt-1';

  return (
    <div
      ref={menuRef}
      role="menu"
      style={{
        backgroundColor: 'var(--bg-surface, #1C1D24)',
        borderColor: 'var(--border-subtle, #2A2B33)',
        borderRadius: 'var(--radius-md, 9px)',
      }}
      className={`absolute ${positionClasses} min-w-[160px] border p-1 z-[160] shadow-lg select-none ${
        align === 'right' ? 'right-0' : 'left-0'
      } ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((item, index) => {
        if (item.divider) {
          return (
            <div
              key={`div-${index}`}
              style={{ backgroundColor: 'var(--border-subtle, #2A2B33)' }}
              className="my-1 h-[1px]"
            />
          );
        }

        const Icon = item.icon;
        const isDanger = item.danger;

        return (
          <button
            key={item.label || index}
            role="menuitem"
            type="button"
            disabled={item.disabled}
            onClick={() => {
              onClose();
              if (item.onClick) item.onClick();
            }}
            style={{
              borderRadius: 'var(--radius-sm, 6px)',
              transitionDuration: 'var(--motion-fast, 140ms)',
              color: isDanger ? 'var(--danger, #E5675E)' : 'var(--text-primary, #EBEBEF)',
            }}
            className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-xs text-left cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] focus-visible:bg-[var(--bg-hover,#26272F)] ${
              item.disabled ? 'opacity-40 pointer-events-none' : ''
            }`}
          >
            {Icon && (
              <Icon
                className="h-3.5 w-3.5 shrink-0"
                style={{
                  color: isDanger ? 'var(--danger, #E5675E)' : 'var(--text-secondary, #9B9BA8)',
                }}
              />
            )}
            <span className="flex-1 truncate">{item.label}</span>
            {item.shortcut && (
              <span
                style={{ color: 'var(--text-tertiary, #6A6B76)' }}
                className="text-[10px] font-mono ml-2"
              >
                {item.shortcut}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default ContextMenu;
