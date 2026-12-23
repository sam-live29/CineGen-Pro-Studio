import { useRef, useState } from 'react';
import { Undo2, Redo2 } from 'lucide-react';
import type { ProductionProject } from '../types/studio';

interface TopBarProps {
  project: ProductionProject;
  canUndo: boolean;
  canRedo: boolean;
  isDirty: boolean;
  lastSavedAt: string | null;
  errorCount: number;
  warningCount: number;
  onRenameProject: (name: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveLocal: () => void;
  onDownloadJson: () => void;
  onOpenProjectFile: (file: File) => void;
  onOpenValidation: () => void;
  onOpenExport: () => void;
}

export function TopBar({
  project,
  canUndo,
  canRedo,
  isDirty,
  lastSavedAt,
  errorCount,
  warningCount,
  onRenameProject,
  onUndo,
  onRedo,
  onSaveLocal,
  onDownloadJson,
  onOpenProjectFile,
  onOpenValidation,
  onOpenExport,
}: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(project.name);

  const commitName = () => {
    setEditingName(false);
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== project.name) {
      onRenameProject(trimmed);
    } else {
      setDraftName(project.name);
    }
  };

  const formattedSave = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  const textBtn =
    'h-8 px-2.5 text-[12px] font-medium text-[#9ea6b2] hover:text-[#eceef2] hover:bg-[#1d2026] rounded-[2px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#d97724]';

  return (
    <header className="h-12 shrink-0 flex items-center justify-between gap-4 px-4 bg-[#141619] border-b border-[#23272e] select-none">
      {/* Left: Plain editable project title (no logo or app branding) */}
      <div className="flex items-center gap-3 min-w-0">
        {editingName ? (
          <input
            type="text"
            aria-label="Project title"
            value={draftName}
            autoFocus
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName();
              if (e.key === 'Escape') {
                setDraftName(project.name);
                setEditingName(false);
              }
            }}
            className="bg-[#0e0f11] border-b border-[#d97724] text-[#eceef2] text-[13px] font-medium px-1.5 py-0.5 w-60 max-w-[55vw] outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftName(project.name);
              setEditingName(true);
            }}
            title="Rename project"
            className="text-[13px] font-medium text-[#eceef2] hover:text-white truncate max-w-[200px] sm:max-w-[340px] text-left transition-colors whitespace-nowrap"
          >
            {project.name}
          </button>
        )}
        <span className="hidden md:inline text-[11px] font-mono tabular-nums text-[#636b77] whitespace-nowrap shrink-0">
          {isDirty ? 'Unsaved' : formattedSave ? `Saved ${formattedSave}` : ''}
        </span>
      </div>

      {/* Right: Clean enterprise actions */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          className="h-8 w-8 flex items-center justify-center text-[#8b939e] hover:text-[#eceef2] hover:bg-[#1d2026] rounded-[2px] disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
          title="Redo (Ctrl+Shift+Z)"
          className="h-8 w-8 flex items-center justify-center text-[#8b939e] hover:text-[#eceef2] hover:bg-[#1d2026] rounded-[2px] disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <span className="h-4 w-px bg-[#262a32] mx-1.5 hidden sm:block" aria-hidden="true" />

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onOpenProjectFile(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`hidden sm:inline-flex items-center ${textBtn}`}
        >
          Open
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              onSaveLocal();
              setSaveMenuOpen((v) => !v);
            }}
            className={textBtn}
          >
            Save
          </button>
          {saveMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setSaveMenuOpen(false)} />
              <div className="absolute right-0 mt-1 w-48 z-40 bg-[#1a1d22] border border-[#2d323b] py-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    onSaveLocal();
                    setSaveMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-[12px] text-[#eceef2] hover:bg-[#252a33]"
                >
                  Save to workspace
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDownloadJson();
                    setSaveMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-[12px] text-[#a3aab5] hover:bg-[#252a33]"
                >
                  Download project JSON
                </button>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenValidation}
          aria-label="Validate production"
          className={`hidden sm:inline-flex items-center ${textBtn} ${
            errorCount > 0
              ? 'text-[#f87171]'
              : warningCount > 0
                ? 'text-[#e8a44c]'
                : 'text-[#8fd1a6]'
          }`}
        >
          <span className="tabular-nums">
            Validate{errorCount > 0 ? ` (${errorCount})` : warningCount > 0 ? ` (${warningCount})` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="ml-1 h-8 px-3.5 rounded-[2px] bg-[#eceef2] hover:bg-white text-[#0e0f11] text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#d97724]"
        >
          Export
        </button>
      </div>
    </header>
  );
}
