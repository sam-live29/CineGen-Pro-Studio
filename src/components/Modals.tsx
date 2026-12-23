import React, { useRef, useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Download,
  Film,
} from 'lucide-react';
import type {
  AspectRatio,
  ProductionProject,
  ValidationIssue,
} from '../types/studio';
import { detectExportCapabilities, exportProjectVideo } from '../utils/exporter';
import { computeTotalDuration } from '../utils/timecode';

interface BriefModalProps {
  open: boolean;
  onClose: () => void;
  onPlanProduction: (params: {
    prompt: string;
    durationSec: number;
    aspectRatio: AspectRatio;
    brandName: string;
  }) => Promise<void>;
}

export function BriefModal({ open, onClose, onPlanProduction }: BriefModalProps) {
  const [prompt, setPrompt] = useState('');
  const [brandName, setBrandName] = useState('');
  const [durationSec, setDurationSec] = useState(30);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onPlanProduction({ prompt: prompt.trim(), durationSec, aspectRatio, brandName: brandName.trim() });
      setPrompt('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to plan production.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="brief-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg bg-[#15171a] border border-[#363c46] rounded-sm shadow-2xl overflow-hidden">
        <div className="h-10 flex items-center justify-between px-4 border-b border-[#272b32]">
          <h2 id="brief-modal-title" className="text-[12px] font-semibold text-[#eceef2]">
            New Directed Production Brief
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close brief dialog"
            className="text-[#8b939e] hover:text-[#eceef2]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="p-4 space-y-3">
          <p className="text-[11px] text-[#a3aab5] leading-relaxed">
            Generates a timed 7-part audiovisual production plan (objective, visual style, storyboard, camera direction, paced voiceover script, music/SFX cues, and end-frame direction). Existing scene visuals are retained until you upload replacement frames.
          </p>

          <div>
            <label htmlFor="brief-prompt" className="block text-[10px] font-medium text-[#8b939e] mb-1">
              Commercial Brief
            </label>
            <textarea
              id="brief-prompt"
              rows={4}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the product, audience, mood, key message, and closing callout…"
              className="w-full bg-[#0e0f11] border border-[#2c313a] focus:border-[#d97724] text-[#eceef2] text-[12px] p-2.5 rounded-sm outline-none resize-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="brief-brand" className="block text-[10px] font-medium text-[#8b939e] mb-1">
                Brand Name
              </label>
              <input
                id="brief-brand"
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Optional"
                className="w-full bg-[#0e0f11] border border-[#2c313a] focus:border-[#d97724] text-[#eceef2] text-[11px] px-2 py-1.5 rounded-sm outline-none"
              />
            </div>
            <div>
              <label htmlFor="brief-duration" className="block text-[10px] font-medium text-[#8b939e] mb-1">
                Duration (s)
              </label>
              <input
                id="brief-duration"
                type="number"
                min={10}
                max={120}
                step={5}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value) || 30)}
                className="w-full bg-[#0e0f11] border border-[#2c313a] focus:border-[#d97724] text-[#eceef2] text-[11px] font-mono tabular-nums px-2 py-1.5 rounded-sm outline-none"
              />
            </div>
            <div>
              <label htmlFor="brief-aspect" className="block text-[10px] font-medium text-[#8b939e] mb-1">
                Aspect Ratio
              </label>
              <select
                id="brief-aspect"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="w-full bg-[#0e0f11] border border-[#2c313a] focus:border-[#d97724] text-[#eceef2] text-[11px] px-2 py-1.5 rounded-sm outline-none"
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
                <option value="4:5">4:5</option>
              </select>
            </div>
          </div>

          {error && (
            <p className="text-[11px] text-[#f87171] bg-[#2a1718] border border-[#5a2a2d] px-2.5 py-2 rounded-sm">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#272b32]">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-sm text-[11px] text-[#c7cdd6] hover:bg-[#23272e]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !prompt.trim()}
              className="h-8 px-4 rounded-sm bg-[#d97724] hover:bg-[#e58835] text-[#0e0f11] text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{busy ? 'Directing Plan…' : 'Create Production Plan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ValidationModalProps {
  open: boolean;
  issues: ValidationIssue[];
  onClose: () => void;
  onJumpToScene: (sceneId: string) => void;
}

export function ValidationModal({ open, issues, onClose, onJumpToScene }: ValidationModalProps) {
  if (!open) return null;

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const passes = issues.filter((i) => i.severity === 'pass');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qa-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg max-h-[82vh] flex flex-col bg-[#15171a] border border-[#363c46] rounded-sm shadow-2xl overflow-hidden">
        <div className="h-10 shrink-0 flex items-center justify-between px-4 border-b border-[#272b32]">
          <h2 id="qa-modal-title" className="text-[12px] font-semibold text-[#eceef2]">
            Pre-Export Validation Report
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close validation report"
            className="text-[#8b939e] hover:text-[#eceef2]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 bg-[#111316] border-b border-[#272b32] flex items-center gap-4 text-[11px] font-mono tabular-nums">
          <span className="text-[#f87171]">{errors.length} error(s)</span>
          <span className="text-[#f59e0b]">{warnings.length} warning(s)</span>
          <span className="text-[#4ade80]">{passes.length} passed</span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#22262d]">
          {issues.map((issue) => (
            <div key={issue.id} className="px-4 py-2.5 flex items-start gap-2.5">
              {issue.severity === 'error' ? (
                <XCircle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" />
              ) : issue.severity === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-[#eceef2]">{issue.message}</span>
                  <span className="text-[10px] font-mono text-[#707885] shrink-0">{issue.category}</span>
                </div>
                <p className="text-[11px] text-[#8b939e] mt-0.5 leading-snug">{issue.detail}</p>
                {issue.sceneId && (
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToScene(issue.sceneId!);
                      onClose();
                    }}
                    className="mt-1 text-[10px] font-medium text-[#d97724] hover:underline"
                  >
                    Inspect scene
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="h-11 shrink-0 flex items-center justify-end px-4 border-t border-[#272b32]">
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-3 rounded-sm bg-[#23272e] hover:bg-[#2d333d] text-[11px] text-[#eceef2]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

interface ExportModalProps {
  open: boolean;
  project: ProductionProject;
  issues: ValidationIssue[];
  onClose: () => void;
}

export function ExportModal({ open, project, issues, onClose }: ExportModalProps) {
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ url: string; filename: string; sizeBytes: number; durationSec: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (!open) return null;

  const caps = detectExportCapabilities();
  const totalDur = computeTotalDuration(project.scenes);
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  const startExport = async () => {
    setRendering(true);
    setError(null);
    setProgress(0);
    setStatusText('Preparing export…');
    if (result) {
      URL.revokeObjectURL(result.url);
      setResult(null);
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const out = await exportProjectVideo(
        project,
        (ratio, text) => {
          setProgress(ratio);
          setStatusText(text);
        },
        ctrl.signal
      );
      const url = URL.createObjectURL(out.blob);
      setResult({
        url,
        filename: out.filename,
        sizeBytes: out.blob.size,
        durationSec: out.durationSec,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setRendering(false);
      abortRef.current = null;
    }
  };

  const handleClose = () => {
    if (rendering && abortRef.current) {
      abortRef.current.abort();
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md bg-[#15171a] border border-[#363c46] rounded-sm shadow-2xl overflow-hidden">
        <div className="h-10 flex items-center justify-between px-4 border-b border-[#272b32]">
          <h2 id="export-modal-title" className="text-[12px] font-semibold text-[#eceef2] flex items-center gap-2">
            <Film className="w-3.5 h-3.5 text-[#a3aab5]" />
            Export Master Video
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close export dialog"
            className="text-[#8b939e] hover:text-[#eceef2]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-[11px]">
          <dl className="grid grid-cols-2 gap-y-2 gap-x-3 bg-[#111316] border border-[#272b32] p-3 rounded-sm font-mono tabular-nums">
            <dt className="text-[#707885]">Resolution</dt>
            <dd className="text-right text-[#eceef2]">{project.settings.resolution}</dd>
            <dt className="text-[#707885]">Aspect Ratio</dt>
            <dd className="text-right text-[#eceef2]">{project.settings.aspectRatio}</dd>
            <dt className="text-[#707885]">Frame Rate</dt>
            <dd className="text-right text-[#eceef2]">{project.settings.frameRate} fps</dd>
            <dt className="text-[#707885]">Duration</dt>
            <dd className="text-right text-[#eceef2]">{totalDur.toFixed(2)}s</dd>
            <dt className="text-[#707885]">Browser Codec</dt>
            <dd className="text-right text-[#c7cdd6]">{caps.containerLabel}</dd>
          </dl>

          <p className="text-[#8b939e] leading-relaxed">
            Renders directly in this browser via real-time canvas compositing and Web Audio capture. Output resolution matches your project setting without claiming upscaled source detail. Keep this tab active during render.
          </p>

          {!caps.mediaRecorderSupported && (
            <div className="p-2.5 bg-[#2a1718] border border-[#5a2a2d] text-[#f87171] rounded-sm">
              MediaRecorder video encoding is not supported in this browser. Download the .studio.json project file to continue on Chrome or Edge.
            </div>
          )}

          {errors.length > 0 && (
            <div className="p-2.5 bg-[#2a1718] border border-[#5a2a2d] text-[#f87171] rounded-sm flex items-start gap-2">
              <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{errors.length} validation error(s) found. Resolve them before final delivery.</span>
            </div>
          )}

          {errors.length === 0 && warnings.length > 0 && (
            <div className="p-2.5 bg-[#282115] border border-[#5a4620] text-[#f59e0b] rounded-sm flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{warnings.length} validation warning(s) noted (e.g., unrendered VO scripts or pacing notes).</span>
            </div>
          )}

          {rendering && (
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between font-mono tabular-nums text-[10px] text-[#a3aab5]">
                <span>{statusText}</span>
                <span>{Math.round(progress * 100)}%</span>
              </div>
              <div className="h-1.5 bg-[#23272e] rounded-sm overflow-hidden">
                <div
                  className="h-full bg-[#d97724] transition-[width] duration-150"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <p className="text-[#f87171] bg-[#2a1718] border border-[#5a2a2d] px-2.5 py-2 rounded-sm">
              {error}
            </p>
          )}

          {result && (
            <div className="p-3 bg-[#16231c] border border-[#2d5a42] rounded-sm space-y-2">
              <div className="flex items-center justify-between text-[#4ade80] font-medium">
                <span>Export complete</span>
                <span className="font-mono tabular-nums text-[10px]">
                  {(result.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                </span>
              </div>
              <p className="font-mono text-[10px] text-[#a3aab5] truncate">{result.filename}</p>
              <a
                href={result.url}
                download={result.filename}
                className="w-full h-8 flex items-center justify-center gap-1.5 bg-[#d97724] hover:bg-[#e58835] text-[#0e0f11] font-semibold rounded-sm"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Video</span>
              </a>
            </div>
          )}
        </div>

        <div className="h-11 flex items-center justify-end gap-2 px-4 border-t border-[#272b32]">
          <button
            type="button"
            onClick={handleClose}
            className="h-7 px-3 rounded-sm text-[11px] text-[#c7cdd6] hover:bg-[#23272e]"
          >
            {rendering ? 'Cancel Render' : 'Close'}
          </button>
          {!rendering && (
            <button
              type="button"
              disabled={!caps.mediaRecorderSupported || project.scenes.length === 0}
              onClick={startExport}
              className="h-7 px-4 rounded-sm bg-[#d97724] hover:bg-[#e58835] text-[#0e0f11] text-[11px] font-semibold disabled:opacity-40"
            >
              {result ? 'Re-Export' : `Render ${caps.containerLabel.split(' ')[0]}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
