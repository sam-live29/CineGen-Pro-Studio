import { useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  Save,
  FolderOpen,
  CheckCircle2,
  AlertTriangle,
  Download,
  FileText,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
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
  onOpenBriefModal: () => void;
  onOpenValidation: () => void;
  onOpenExport: () => void;
  onToggleInspector?: () => void;
  inspectorOpen?: boolean;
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
  onOpenBriefModal,
  onOpenValidation,
  onOpenExport,
  onToggleInspector,
  inspectorOpen,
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

  return (
    <header className="h-11 shrink-0 flex items-center justify-between gap-3 px-3 bg-[#15171a] border-b border-[#272b32] select-none">
      {/* Left: Studio mark + Editable Project Name */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-[12px] font-semibold tracking-tight text-[#eceef2] whitespace-nowrap shrink-0">
          Production Studio
        </span>
        <span className="h-3.5 w-px bg-[#2c313a] hidden sm:block shrink-0" aria-hidden="true" />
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
            className="hidden sm:block bg-[#0e0f11] border border-[#d97724] text-[#eceef2] text-[12px] px-2 py-0.5 rounded-sm w-56 outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftName(project.name);
              setEditingName(true);
            }}
            title="Click to rename project"
            className="hidden sm:block text-[12px] text-[#a3aab5] hover:text-[#eceef2] truncate max-w-[220px] md:max-w-[280px] text-left transition-colors whitespace-nowrap"
          >
            {project.name}
          </button>
        )}
        <span className="hidden lg:inline-block text-[11px] font-mono tabular-nums text-[#707885] whitespace-nowrap shrink-0">
          {isDirty ? 'Unsaved changes' : formattedSave ? `Saved ${formattedSave}` : 'Local workspace'}
        </span>
      </div>

      {/* Right: Operational Controls */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Undo / Redo */}
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          className="h-7 w-7 flex items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e] disabled:opacity-35 disabled:hover:bg-transparent transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#d97724]"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
          title="Redo (Ctrl+Shift+Z)"
          className="h-7 w-7 flex items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e] disabled:opacity-35 disabled:hover:bg-transparent transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#d97724]"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <span className="h-3.5 w-px bg-[#2c313a] mx-1 hidden md:block" aria-hidden="true" />

        {/* New Directed Brief */}
        <button
          type="button"
          onClick={onOpenBriefModal}
          className="hidden md:flex items-center gap-1.5 h-7 px-2.5 rounded-sm text-[11px] font-medium text-[#c7cdd6] hover:text-[#eceef2] hover:bg-[#23272e] transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#d97724]"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Brief</span>
        </button>

        {/* Open Project JSON */}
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
          aria-label="Open project file"
          title="Open saved .studio.json project"
          className="hidden md:flex items-center gap-1.5 h-7 px-2.5 rounded-sm text-[11px] font-medium text-[#c7cdd6] hover:text-[#eceef2] hover:bg-[#23272e] transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#d97724]"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Open</span>
        </button>

        {/* Save dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              onSaveLocal();
              setSaveMenuOpen((v) => !v);
            }}
            aria-label="Save project"
            className="flex items-center gap-1.5 h-7 px-2.5 rounded-sm text-[11px] font-medium text-[#c7cdd6] hover:text-[#eceef2] hover:bg-[#23272e] transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#d97724]"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save</span>
          </button>
          {saveMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setSaveMenuOpen(false)} />
              <div className="absolute right-0 mt-1 w-48 z-40 bg-[#1c1f24] border border-[#363c46] rounded-sm py-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    onSaveLocal();
                    setSaveMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-[11px] text-[#eceef2] hover:bg-[#2a2f38]"
                >
                  Save to browser workspace
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDownloadJson();
                    setSaveMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-[11px] text-[#c7cdd6] hover:bg-[#2a2f38]"
                >
                  Download project (.studio.json)
                </button>
              </div>
            </>
          )}
        </div>

        {/* Validation QA button */}
        <button
          type="button"
          onClick={onOpenValidation}
          aria-label="Validate production"
          className="hidden sm:flex items-center gap-1.5 h-7 px-2.5 rounded-sm text-[11px] font-medium text-[#c7cdd6] hover:text-[#eceef2] hover:bg-[#23272e] transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#d97724]"
        >
          {errorCount > 0 ? (
            <XCircle className="w-3.5 h-3.5 text-[#f87171]" />
          ) : warningCount > 0 ? (
            <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b]" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-[#4ade80]" />
          )}
          <span className="tabular-nums">
            Validate{errorCount > 0 ? ` (${errorCount})` : warningCount > 0 ? ` (${warningCount})` : ''}
          </span>
        </button>

        {/* Inspector toggle (desktop) */}
        {onToggleInspector && (
          <button
            type="button"
            onClick={onToggleInspector}
            aria-label={inspectorOpen ? 'Hide inspector panel' : 'Show inspector panel'}
            title="Toggle settings panel"
            className={`hidden lg:flex h-7 w-7 items-center justify-center rounded-sm transition-colors ${
              inspectorOpen ? 'text-[#eceef2] bg-[#23272e]' : 'text-[#707885] hover:text-[#eceef2] hover:bg-[#23272e]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Primary Action: Export */}
        <button
          type="button"
          onClick={onOpenExport}
          className="ml-1 flex items-center gap-1.5 h-7 px-3 rounded-sm bg-[#d97724] hover:bg-[#e58835] text-[#0e0f11] text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#eceef2]"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}
