import React, { useState, useRef, useEffect } from 'react';
import {
  Folder,
  Plus,
  ChevronDown,
  MoreHorizontal,
  Pencil,
  Trash2,
  Check,
  X,
  Compass,
  TrendingUp,
  Cpu,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { getStoredSpaces, setStoredSpaces } from './sidebarUtils';
import SidebarTooltip from './SidebarTooltip';

const ICON_MAP = {
  'trending-up': TrendingUp,
  cpu: Cpu,
  compass: Compass,
  folder: Folder,
};

/**
 * Individual Project Space Item
 */
function ProjectItem({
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
  const [editName, setEditName] = useState(project.name);
  const [isOver, setIsOver] = useState(false);
  const menuRef = useRef(null);
  const inputRef = useRef(null);

  const IconComponent = ICON_MAP[project.icon] || Folder;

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

  useEffect(() => {
    if (isEditing) {
      setEditName(project.name);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isEditing, project.name]);

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!isOver) setIsOver(true);
  };

  const handleDragLeave = () => {
    setIsOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsOver(false);
    const sessionId = e.dataTransfer.getData('text/plain');
    if (sessionId && onDropSession) {
      onDropSession(project.id, sessionId);
    }
  };

  const handleSaveRename = (e) => {
    e?.stopPropagation();
    if (editName.trim() && editName.trim() !== project.name) {
      onRename(project.id, editName.trim());
    }
    setIsEditing(false);
  };

  if (isCollapsed) {
    return (
      <SidebarTooltip content={project.name} side="right">
        <button
          type="button"
          onClick={() => onSelect(project.id)}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            'group relative flex h-9 w-9 items-center justify-center rounded-lg transition-all duration-150',
            isOver && 'ring-2 ring-sky-400 bg-sky-500/20 scale-105',
            isActive
              ? 'bg-white/10 text-white'
              : 'text-neutral-400 hover:bg-white/5 hover:text-white'
          )}
          aria-label={project.name}
        >
          <span
            className="h-2 w-2 rounded-full absolute top-1.5 right-1.5"
            style={{ backgroundColor: project.color || '#38bdf8' }}
          />
          <IconComponent className="h-4 w-4" />
        </button>
      </SidebarTooltip>
    );
  }

  if (isEditing) {
    return (
      <div className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 border border-white/20">
        <input
          ref={inputRef}
          type="text"
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSaveRename(e);
            if (e.key === 'Escape') setIsEditing(false);
          }}
          className="flex-1 bg-transparent text-xs text-white focus:outline-none"
        />
        <button
          type="button"
          onClick={handleSaveRename}
          className="text-emerald-400 p-0.5 hover:bg-emerald-400/10 rounded"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setIsEditing(false)}
          className="text-neutral-400 p-0.5 hover:bg-white/10 rounded"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => onSelect(project.id)}
      className={cn(
        'group relative flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-all duration-150 cursor-pointer select-none',
        isOver
          ? 'bg-sky-500/15 border-dashed border-sky-400 text-white ring-1 ring-sky-400/50 scale-[1.01]'
          : isActive
          ? 'bg-white/10 text-white font-medium'
          : 'text-neutral-300 hover:bg-white/5 hover:text-white border border-transparent'
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span
          className="h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: project.color || '#38bdf8' }}
        />
        <span className="truncate font-medium">{project.name}</span>
        {isOver && (
          <span className="ml-1 text-[10px] font-semibold text-sky-400 animate-pulse">
            Drop here
          </span>
        )}
      </div>

      <div className="relative shrink-0 flex items-center" ref={menuRef}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
          className={cn(
            'p-1 rounded-md transition-all duration-150',
            menuOpen
              ? 'bg-white/15 text-white opacity-100'
              : 'opacity-0 group-hover:opacity-100 text-neutral-400 hover:bg-white/10 hover:text-white'
          )}
          title="Space options"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>

        {menuOpen && (
          <div
            className="absolute right-0 top-full mt-1 w-36 rounded-lg bg-[#1a1a1a] border border-white/10 p-1 shadow-2xl z-[120] animate-in fade-in zoom-in-95 backdrop-blur-md"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
                setIsEditing(true);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-neutral-200 hover:bg-white/10 hover:text-white transition-colors"
            >
              <Pencil className="h-3.5 w-3.5 text-neutral-400" />
              <span>Rename</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
                onDelete(project.id);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-500/15 hover:text-red-300 transition-colors mt-0.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * SidebarProjects Component
 * Collapsible section managing structured research spaces with drop-zone capabilities.
 */
export function SidebarProjects({
  activeProjectId = null,
  isCollapsed = false,
  onSelectProject,
  onSessionAssigned,
}) {
  const [isOpen, setIsOpen] = useState(true);
  const [projects, setProjects] = useState(getStoredSpaces);
  const [isCreating, setIsCreating] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');

  const handleCreateSpace = (e) => {
    e?.preventDefault();
    if (!newSpaceName.trim()) return;

    const colors = ['#38bdf8', '#a78bfa', '#34d399', '#f43f5e', '#fbbf24', '#ec4899'];
    const newProject = {
      id: `space-${Date.now()}`,
      name: newSpaceName.trim(),
      color: colors[projects.length % colors.length],
      icon: 'folder',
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

  const handleDropSession = (projectId, sessionId) => {
    if (onSessionAssigned) {
      onSessionAssigned(projectId, sessionId);
    }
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
            onDropSession={handleDropSession}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="mb-4">
      {/* Section Header */}
      <div className="flex items-center justify-between px-2 py-1">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-neutral-400 hover:text-neutral-200 uppercase transition-colors select-none group"
          aria-expanded={isOpen}
        >
          <span>Projects</span>
          <span className="rounded-full bg-white/5 px-1.5 py-0.2 text-[10px] font-mono text-neutral-400 group-hover:text-neutral-300">
            {projects.length}
          </span>
          <ChevronDown
            className={cn(
              'h-3 w-3 text-neutral-400 group-hover:text-neutral-300 transition-transform duration-150',
              isOpen ? 'rotate-0' : '-rotate-90'
            )}
          />
        </button>

        <button
          type="button"
          onClick={() => setIsCreating(true)}
          className="flex h-5 w-5 items-center justify-center rounded text-neutral-400 hover:bg-white/10 hover:text-white transition-colors"
          title="New Space"
          aria-label="New Space"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {isOpen && (
        <div className="mt-1 space-y-0.5 px-1">
          {/* Inline Space Creation Input */}
          {isCreating && (
            <form
              onSubmit={handleCreateSpace}
              className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1.5 border border-white/20 mb-1"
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
                className="flex-1 bg-transparent text-xs text-white focus:outline-none placeholder-neutral-500"
              />
              <button
                type="submit"
                className="text-emerald-400 p-0.5 hover:bg-emerald-400/10 rounded"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="text-neutral-400 p-0.5 hover:bg-white/10 rounded"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          )}

          {projects.length === 0 ? (
            <div className="px-2 py-3 text-center text-xs text-neutral-500">
              <p>No project spaces yet</p>
              <button
                type="button"
                onClick={() => setIsCreating(true)}
                className="mt-1 text-sky-400 hover:underline"
              >
                Create your first space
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
                onDropSession={handleDropSession}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default SidebarProjects;
