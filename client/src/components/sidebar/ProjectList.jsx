import React, { useState, useRef, useEffect } from 'react';
import {
  Folder,
  Plus,
  ChevronDown,
  MoreHorizontal,
  Pencil,
  Trash2,
  Archive,
  ArrowRight,
  Check,
  X,
} from 'lucide-react';
import Tooltip from './Tooltip';
import ContextMenu from './ContextMenu';
import { getStoredSpaces, setStoredSpaces } from './sidebarUtils';

/**
 * Individual Project Space Item
 */
export function ProjectItem({
  project,
  isActive = false,
  isCollapsed = false,
  onSelect,
  onRename,
  onDelete,
  onDropSession,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [editName, setEditName] = useState(project.name);
  const triggerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isEditing) {
      setEditName(project.name);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isEditing, project.name]);

  const handleSaveRename = (e) => {
    e?.stopPropagation();
    if (editName.trim() && editName.trim() !== project.name) {
      onRename(project.id, editName.trim());
    }
    setIsEditing(false);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const sessionId = e.dataTransfer.getData('text/plain');
    if (sessionId && onDropSession) {
      onDropSession(sessionId, project.id);
    }
  };

  if (isCollapsed) {
    return (
      <Tooltip content={project.name} side="right" enabled={true}>
        <button
          type="button"
          onClick={() => onSelect(project.id)}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          aria-label={project.name}
          aria-current={isActive ? 'page' : undefined}
          style={{
            borderRadius: 'var(--radius-sm, 6px)',
            backgroundColor: isDragOver
              ? 'rgba(124, 146, 255, 0.18)'
              : isActive
              ? 'var(--bg-active-accent, rgba(124,146,255,.14))'
              : 'transparent',
            borderColor: isDragOver ? 'var(--accent, #7C92FF)' : 'transparent',
            color: isActive || isDragOver ? 'var(--accent, #7C92FF)' : 'var(--text-secondary, #9B9BA8)',
            transitionDuration: 'var(--motion-fast, 140ms)',
          }}
          className="relative flex h-8 w-8 items-center justify-center border cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
        >
          <span
            className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: project.color || 'var(--accent, #7C92FF)' }}
          />
          <Folder className="h-3.5 w-3.5" />
        </button>
      </Tooltip>
    );
  }

  if (isEditing) {
    return (
      <div
        style={{
          backgroundColor: 'var(--bg-surface, #1C1D24)',
          borderColor: 'var(--border-subtle, #2A2B33)',
          borderRadius: 'var(--radius-sm, 6px)',
        }}
        className="flex items-center gap-1 border px-2 py-1"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          type="text"
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSaveRename(e);
            if (e.key === 'Escape') setIsEditing(false);
          }}
          style={{ color: 'var(--text-primary, #EBEBEF)' }}
          className="flex-1 bg-transparent text-xs focus:outline-none"
        />
        <button
          type="button"
          onClick={handleSaveRename}
          aria-label="Confirm rename"
          className="p-0.5 text-emerald-400 hover:bg-white/5 rounded cursor-pointer"
        >
          <Check className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => setIsEditing(false)}
          aria-label="Cancel rename"
          className="p-0.5 text-[var(--text-tertiary,#6A6B76)] hover:text-white rounded cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  }

  const contextMenuItems = [
    {
      label: 'Rename',
      icon: Pencil,
      onClick: () => setIsEditing(true),
    },
    {
      label: 'Archive Space',
      icon: Archive,
      onClick: () => {
        // Archive space handler
      },
    },
    {
      divider: true,
    },
    {
      label: 'Delete Space',
      icon: Trash2,
      danger: true,
      onClick: () => onDelete(project.id),
    },
  ];

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(project.id)}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(project.id);
        }
      }}
      aria-current={isActive ? 'page' : undefined}
      style={{
        borderRadius: 'var(--radius-md, 9px)',
        backgroundColor: isDragOver
          ? 'rgba(124, 146, 255, 0.16)'
          : isActive
          ? 'var(--bg-active-accent, rgba(124,146,255,.14))'
          : 'transparent',
        borderColor: isDragOver ? 'var(--accent, #7C92FF)' : 'transparent',
        color: isActive || isDragOver ? 'var(--text-primary, #EBEBEF)' : 'var(--text-secondary, #9B9BA8)',
        transitionDuration: 'var(--motion-fast, 140ms)',
      }}
      className="group relative flex w-full items-center justify-between px-2.5 py-1.5 text-xs text-left cursor-pointer select-none outline-none border hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span
          className="h-1.5 w-1.5 rounded-full shrink-0"
          style={{ backgroundColor: project.color || 'var(--accent, #7C92FF)' }}
        />
        <span className="truncate">{project.name}</span>
      </div>

      {/* Context Menu Trigger */}
      <div className="relative shrink-0 flex items-center" ref={triggerRef}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
          aria-label="Space actions"
          aria-expanded={menuOpen}
          aria-haspopup="true"
          style={{
            borderRadius: 'var(--radius-sm, 6px)',
            transitionDuration: 'var(--motion-fast, 140ms)',
          }}
          className={`p-1 text-[var(--text-tertiary,#6A6B76)] hover:bg-[var(--bg-surface-2,#212228)] hover:text-[var(--text-primary,#EBEBEF)] cursor-pointer outline-none ${
            menuOpen ? 'opacity-100 bg-[var(--bg-surface-2,#212228)] text-[var(--text-primary,#EBEBEF)]' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <MoreHorizontal className="h-3 w-3" />
        </button>

        <ContextMenu
          isOpen={menuOpen}
          onClose={() => setMenuOpen(false)}
          items={contextMenuItems}
          align="right"
        />
      </div>
    </div>
  );
}

/**
 * ProjectList Component
 * Manages user research spaces with collapsible section, inline create, and empty/loading states
 */
export function ProjectList({
  activeProjectId = null,
  isCollapsed = false,
  isLoading = false,
  onSelectProject,
  onDropSession,
}) {
  const [isOpen, setIsOpen] = useState(true);
  const [projects, setProjects] = useState(getStoredSpaces);
  const [isCreating, setIsCreating] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');

  const handleCreateSpace = (e) => {
    e?.preventDefault();
    if (!newSpaceName.trim()) return;

    const colors = ['#7C92FF', '#38BDF8', '#A78BFA', '#34D399', '#FB923C', '#F472B6'];
    const newProject = {
      id: `space-${Date.now()}`,
      name: newSpaceName.trim(),
      color: colors[projects.length % colors.length],
      count: 0,
    };

    const updated = [...projects, newProject];
    setProjects(updated);
    setStoredSpaces(updated);
    setNewSpaceName('');
    setIsCreating(false);
  };

  const handleRename = (id, name) => {
    const updated = projects.map((p) => (p.id === id ? { ...p, name } : p));
    setProjects(updated);
    setStoredSpaces(updated);
  };

  const handleDelete = (id) => {
    const updated = projects.filter((p) => p.id !== id);
    setProjects(updated);
    setStoredSpaces(updated);
  };

  if (isCollapsed) {
    return (
      <div className="flex flex-col items-center gap-1 py-1">
        {projects.map((project) => (
          <ProjectItem
            key={project.id}
            project={project}
            isActive={activeProjectId === project.id}
            isCollapsed={true}
            onSelect={onSelectProject}
            onRename={handleRename}
            onDelete={handleDelete}
            onDropSession={onDropSession}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="mb-3 select-none">
      {/* Section Header */}
      <div className="flex items-center justify-between px-2.5 py-1">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          style={{
            color: 'var(--text-tertiary, #6A6B76)',
            transitionDuration: 'var(--motion-fast, 140ms)',
          }}
          className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider uppercase cursor-pointer hover:text-[var(--text-secondary,#9B9BA8)] outline-none"
        >
          <span>Projects</span>
          <span
            style={{
              backgroundColor: 'var(--bg-surface-2, #212228)',
              borderColor: 'var(--border-subtle, #2A2B33)',
              borderRadius: '4px',
              color: 'var(--text-tertiary, #6A6B76)',
            }}
            className="border px-1 py-0.2 text-[9px] font-mono leading-none"
          >
            {projects.length}
          </span>
          <ChevronDown
            className={`h-3 w-3 transition-transform duration-[var(--motion-fast,140ms)] ${
              isOpen ? 'rotate-0' : '-rotate-90'
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => setIsCreating(true)}
          aria-label="Add project space"
          style={{
            borderRadius: 'var(--radius-sm, 6px)',
            color: 'var(--text-tertiary, #6A6B76)',
            transitionDuration: 'var(--motion-fast, 140ms)',
          }}
          className="flex h-5 w-5 items-center justify-center cursor-pointer outline-none hover:bg-[var(--bg-hover,#26272F)] hover:text-[var(--text-primary,#EBEBEF)] focus-visible:ring-1 focus-visible:ring-[var(--accent,#7C92FF)]"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>

      {isOpen && (
        <div className="mt-1 space-y-0.5 px-1">
          {/* Inline Create Input */}
          {isCreating && (
            <form
              onSubmit={handleCreateSpace}
              style={{
                backgroundColor: 'var(--bg-surface, #1C1D24)',
                borderColor: 'var(--border-subtle, #2A2B33)',
                borderRadius: 'var(--radius-sm, 6px)',
              }}
              className="flex items-center gap-1 border px-2 py-1 mb-1"
            >
              <input
                type="text"
                autoFocus
                placeholder="Space name..."
                value={newSpaceName}
                onChange={(e) => setNewSpaceName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setIsCreating(false);
                }}
                style={{ color: 'var(--text-primary, #EBEBEF)' }}
                className="flex-1 bg-transparent text-xs placeholder-[var(--text-tertiary,#6A6B76)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Confirm space creation"
                className="p-0.5 text-emerald-400 hover:bg-white/5 rounded cursor-pointer"
              >
                <Check className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                aria-label="Cancel space creation"
                className="p-0.5 text-[var(--text-tertiary,#6A6B76)] hover:text-white rounded cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </form>
          )}

          {/* Loading Skeleton */}
          {isLoading ? (
            <div className="space-y-1 py-1">
              <div
                style={{ backgroundColor: 'var(--bg-surface-2, #212228)' }}
                className="h-6 w-full rounded animate-pulse"
              />
              <div
                style={{ backgroundColor: 'var(--bg-surface-2, #212228)' }}
                className="h-6 w-4/5 rounded animate-pulse"
              />
            </div>
          ) : projects.length === 0 ? (
            /* Empty State */
            <div
              style={{
                backgroundColor: 'var(--bg-surface, #1C1D24)',
                borderColor: 'var(--border-subtle, #2A2B33)',
                borderRadius: 'var(--radius-md, 9px)',
              }}
              className="border px-3 py-3 text-center my-1"
            >
              <p style={{ color: 'var(--text-secondary, #9B9BA8)' }} className="text-xs">
                Create your first research space
              </p>
              <button
                type="button"
                onClick={() => setIsCreating(true)}
                style={{
                  backgroundColor: 'var(--bg-surface-2, #212228)',
                  borderColor: 'var(--border-subtle, #2A2B33)',
                  borderRadius: 'var(--radius-sm, 6px)',
                  color: 'var(--text-primary, #EBEBEF)',
                }}
                className="mt-2 inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs cursor-pointer hover:bg-[var(--bg-hover,#26272F)]"
              >
                <Plus className="h-3 w-3 text-[var(--accent,#7C92FF)]" />
                <span>New Space</span>
              </button>
            </div>
          ) : (
            projects.map((project) => (
              <ProjectItem
                key={project.id}
                project={project}
                isActive={activeProjectId === project.id}
                isCollapsed={false}
                onSelect={onSelectProject}
                onRename={handleRename}
                onDelete={handleDelete}
                onDropSession={onDropSession}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default ProjectList;
