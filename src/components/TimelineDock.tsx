import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Copy,
  Scissors,
  Trash2,
  ArrowLeft,
  ArrowRight,
  ZoomIn,
  ZoomOut,
  Volume2,
  Music,
  Waves,
  AlertTriangle,
} from 'lucide-react';
import type { ProductionProject, SfxCue } from '../types/studio';
import {
  computeSceneRanges,
  computeTotalDuration,
  evaluateVoiceoverFit,
  formatShortDuration,
} from '../utils/timecode';
import { buildScriptPacingEnvelope, computeMusicGainAtTime } from '../utils/timelineOps';

interface TimelineDockProps {
  project: ProductionProject;
  selectedSceneId: string;
  selectedSfxId: string | null;
  playheadSec: number;
  onSelectScene: (sceneId: string, jumpToStart?: boolean) => void;
  onSelectSfx: (cue: SfxCue | null) => void;
  onSeek: (timeSec: number) => void;
  onAddScene: () => void;
  onDuplicateScene: () => void;
  onSplitAtPlayhead: () => void;
  onDeleteScene: () => void;
  onMoveScene: (direction: -1 | 1) => void;
  onResizeScene: (sceneId: string, durationSec: number) => void;
  onToggleTrackFlag: (track: 'vo' | 'music' | 'sfx', flag: 'muted' | 'solo') => void;
}

const CAMERA_LABELS: Record<string, string> = {
  static: 'Locked',
  'push-in': 'Push In',
  'pull-out': 'Pull Out',
  'pan-left': 'Pan L',
  'pan-right': 'Pan R',
  'tilt-up': 'Tilt Up',
  'tilt-down': 'Tilt Dn',
};

export function TimelineDock({
  project,
  selectedSceneId,
  selectedSfxId,
  playheadSec,
  onSelectScene,
  onSelectSfx,
  onSeek,
  onAddScene,
  onDuplicateScene,
  onSplitAtPlayhead,
  onDeleteScene,
  onMoveScene,
  onResizeScene,
  onToggleTrackFlag,
}: TimelineDockProps) {
  const [pxPerSec, setPxPerSec] = useState(42);
  const trackAreaRef = useRef<HTMLDivElement>(null);

  const ranges = useMemo(() => computeSceneRanges(project.scenes), [project.scenes]);
  const totalDur = computeTotalDuration(project.scenes);
  const targetDur = project.settings.targetDurationSec;
  const timelineWidth = Math.max(760, Math.ceil((totalDur + 2) * pxPerSec));
  const selectedIndex = project.scenes.findIndex((s) => s.id === selectedSceneId);
  const durDelta = Math.abs(totalDur - targetDur);

  // Build ruler tick marks
  const rulerStep = pxPerSec < 28 ? 5 : pxPerSec < 50 ? 2 : 1;
  const ticks: number[] = [];
  for (let t = 0; t <= Math.ceil(totalDur + 2); t += rulerStep) {
    ticks.push(t);
  }

  // Sample music auto-ducking & fade envelope curve for visual clarity
  const musicEnvelopePath = useMemo(() => {
    const samples = 100;
    const maxPossible = Math.max(0.05, computeMusicGainAtTime({ ...project, voTrack: { ...project.voTrack, muted: true }, musicTrack: { ...project.musicTrack, fadeInSec: 0, fadeOutSec: 0 } }, totalDur / 2));
    const pts: string[] = [];
    for (let i = 0; i <= samples; i++) {
      const t = (i / samples) * totalDur;
      const g = computeMusicGainAtTime(project, t);
      const x = (i / samples) * (totalDur * pxPerSec);
      const norm = Math.min(1, g / maxPossible);
      const y = 38 - norm * 30;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return `0,42 ${pts.join(' ')} ${(totalDur * pxPerSec).toFixed(1)},42`;
  }, [project, totalDur, pxPerSec]);

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const updateFromClientX = (clientX: number) => {
      const x = Math.max(0, clientX - rect.left);
      onSeek(Math.min(totalDur, x / pxPerSec));
    };
    updateFromClientX(e.clientX);
    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleTrimPointerDown = (e: React.PointerEvent, sceneId: string, startDuration: number) => {
    e.stopPropagation();
    const startX = e.clientX;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const nextDur = Math.round((startDuration + dx / pxPerSec) * 2) / 2;
      onResizeScene(sceneId, Math.max(1, Math.min(60, nextDur)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <section
      aria-label="Timeline and scene strip"
      className="flex flex-col h-full bg-[#15171a] border-t border-[#272b32] select-none min-h-0"
    >
      {/* Timeline Toolbar */}
      <div className="h-8 shrink-0 flex items-center justify-between gap-2 px-3 bg-[#15171a] border-b border-[#272b32]">
        <div className="flex items-center gap-0.5 overflow-x-auto">
          <button
            type="button"
            onClick={onAddScene}
            className="h-6 px-2 flex items-center gap-1 rounded-sm text-[11px] text-[#c7cdd6] hover:text-[#eceef2] hover:bg-[#23272e] whitespace-nowrap shrink-0"
          >
            <Plus className="w-3 h-3" />
            <span>Scene</span>
          </button>
          <button
            type="button"
            onClick={onSplitAtPlayhead}
            title="Split scene at playhead"
            className="h-6 px-2 flex items-center gap-1 rounded-sm text-[11px] text-[#c7cdd6] hover:text-[#eceef2] hover:bg-[#23272e] whitespace-nowrap shrink-0"
          >
            <Scissors className="w-3 h-3" />
            <span className="hidden sm:inline">Split</span>
          </button>
          <button
            type="button"
            onClick={onDuplicateScene}
            title="Duplicate selected scene"
            className="h-6 w-6 flex items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e] shrink-0"
            aria-label="Duplicate scene"
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onMoveScene(-1)}
            disabled={selectedIndex <= 0}
            aria-label="Move scene earlier"
            title="Move scene left"
            className="h-6 w-6 flex items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e] disabled:opacity-30 shrink-0"
          >
            <ArrowLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onMoveScene(1)}
            disabled={selectedIndex < 0 || selectedIndex >= project.scenes.length - 1}
            aria-label="Move scene later"
            title="Move scene right"
            className="h-6 w-6 flex items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e] disabled:opacity-30 shrink-0"
          >
            <ArrowRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onDeleteScene}
            disabled={project.scenes.length <= 1}
            aria-label="Delete selected scene"
            title="Delete scene"
            className="h-6 w-6 flex items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#f87171] hover:bg-[#23272e] disabled:opacity-30 shrink-0"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5 font-mono tabular-nums text-[11px]">
            <span className={durDelta > 0.05 ? 'text-[#f59e0b]' : 'text-[#eceef2]'} data-testid="timeline-total-duration">
              {totalDur.toFixed(1)}s
            </span>
            <span className="text-[#707885]">/ {targetDur.toFixed(1)}s target</span>
          </div>

          <div className="hidden sm:flex items-center gap-1 border-l border-[#272b32] pl-2.5">
            <button
              type="button"
              onClick={() => setPxPerSec((p) => Math.max(18, p - 8))}
              aria-label="Zoom out timeline"
              className="h-6 w-6 flex items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPxPerSec(36)}
              className="h-6 px-1.5 rounded-sm text-[10px] font-mono text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e]"
            >
              Fit
            </button>
            <button
              type="button"
              onClick={() => setPxPerSec((p) => Math.min(110, p + 8))}
              aria-label="Zoom in timeline"
              className="h-6 w-6 flex items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Track headers + Scrollable timeline lanes */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Track Header Column */}
        <div className="w-[104px] sm:w-[132px] shrink-0 flex flex-col bg-[#121417] border-r border-[#272b32]">
          <div className="h-6 border-b border-[#272b32] flex items-center px-2 text-[10px] font-mono text-[#707885]">
            TC {project.settings.frameRate}fps
          </div>
          <div className="h-[74px] border-b border-[#272b32] flex flex-col justify-center px-2 gap-0.5">
            <span className="text-[11px] font-medium text-[#eceef2]">V1 · Picture</span>
            <span className="text-[10px] font-mono text-[#707885] tabular-nums">
              {project.scenes.length} shots
            </span>
          </div>
          <TrackHeaderRow
            label="A1 · VO"
            icon={<Volume2 className="w-3 h-3" />}
            gainDb={project.voTrack.gainDb}
            muted={project.voTrack.muted}
            solo={project.voTrack.solo}
            onMute={() => onToggleTrackFlag('vo', 'muted')}
            onSolo={() => onToggleTrackFlag('vo', 'solo')}
          />
          <TrackHeaderRow
            label="A2 · Music"
            icon={<Music className="w-3 h-3" />}
            gainDb={project.musicTrack.gainDb}
            muted={project.musicTrack.muted}
            solo={project.musicTrack.solo}
            onMute={() => onToggleTrackFlag('music', 'muted')}
            onSolo={() => onToggleTrackFlag('music', 'solo')}
          />
          <TrackHeaderRow
            label="A3 · SFX"
            icon={<Waves className="w-3 h-3" />}
            gainDb={project.sfxTrack.gainDb}
            muted={project.sfxTrack.muted}
            solo={project.sfxTrack.solo}
            onMute={() => onToggleTrackFlag('sfx', 'muted')}
            onSolo={() => onToggleTrackFlag('sfx', 'solo')}
          />
        </div>

        {/* Right Scrollable Lanes */}
        <div ref={trackAreaRef} className="flex-1 overflow-x-auto overflow-y-auto relative bg-[#0e0f11]">
          <div style={{ width: `${timelineWidth}px` }} className="relative min-h-full">
            {/* Playhead vertical line */}
            <div
              className="absolute top-0 bottom-0 w-px bg-[#d97724] pointer-events-none z-20"
              style={{ left: `${playheadSec * pxPerSec}px` }}
            >
              <div className="w-2.5 h-2.5 -ml-[4.5px] bg-[#d97724] rotate-45 -mt-1.5 rounded-[1px]" />
            </div>

            {/* Time Ruler */}
            <div
              role="slider"
              tabIndex={0}
              aria-label="Timeline ruler playhead scrubber"
              aria-valuemin={0}
              aria-valuemax={totalDur}
              aria-valuenow={Number(playheadSec.toFixed(2))}
              onPointerDown={handleRulerPointerDown}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') onSeek(Math.min(totalDur, playheadSec + 0.5));
                if (e.key === 'ArrowLeft') onSeek(Math.max(0, playheadSec - 0.5));
              }}
              className="h-6 border-b border-[#272b32] bg-[#15171a] relative cursor-ew-resize"
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 bottom-0 border-l border-[#2c313a] pl-1 flex items-center"
                  style={{ left: `${t * pxPerSec}px` }}
                >
                  <span className="text-[10px] font-mono tabular-nums text-[#707885]">
                    {t}s
                  </span>
                </div>
              ))}
            </div>

            {/* V1 · Scene Strip Track */}
            <div className="h-[74px] border-b border-[#272b32] relative flex items-stretch py-1.5">
              {ranges.map((r) => {
                const isSelected = r.scene.id === selectedSceneId;
                const widthPx = Math.max(46, r.scene.durationSec * pxPerSec);
                return (
                  <div
                    key={r.scene.id}
                    style={{
                      position: 'absolute',
                      left: `${r.startSec * pxPerSec}px`,
                      width: `${widthPx - 2}px`,
                      top: '6px',
                      bottom: '6px',
                    }}
                    className={`group rounded-sm overflow-hidden border transition-colors ${
                      isSelected
                        ? 'border-[#d97724] z-10'
                        : 'border-[#2d323b] hover:border-[#4b5260]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectScene(r.scene.id, true)}
                      aria-label={`Select scene ${r.index + 1}: ${r.scene.title}`}
                      className="w-full h-full relative text-left flex flex-col justify-between bg-[#1c1f24] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#d97724]"
                    >
                      {r.scene.mediaUrl && r.scene.mediaType === 'image' && (
                        <img
                          src={r.scene.mediaUrl}
                          alt={r.scene.title}
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:opacity-70 transition-opacity pointer-events-none"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/55 pointer-events-none" />

                      <div className="relative z-10 flex items-center justify-between px-1.5 pt-1 text-[10px] font-mono tabular-nums">
                        <span className="font-semibold text-[#eceef2]">
                          {String(r.index + 1).padStart(2, '0')}
                        </span>
                        <span className="text-[#c7cdd6]">
                          {formatShortDuration(r.scene.durationSec)}
                        </span>
                      </div>

                      <div className="relative z-10 px-1.5 pb-1 leading-tight">
                        <div className="text-[11px] font-medium text-[#eceef2] truncate">
                          {r.scene.title}
                        </div>
                        <div className="text-[9px] text-[#a3aab5] truncate">
                          {CAMERA_LABELS[r.scene.cameraMove] || r.scene.cameraMove}
                          {r.scene.transitionIn !== 'cut' ? ` · ${r.scene.transitionIn.replace('-', ' ')}` : ''}
                        </div>
                      </div>
                    </button>

                    {/* Right-edge duration trim handle */}
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Trim duration of ${r.scene.title}`}
                      onPointerDown={(e) => handleTrimPointerDown(e, r.scene.id, r.scene.durationSec)}
                      title="Drag to trim duration"
                      className="absolute top-0 right-0 bottom-0 w-2 cursor-col-resize hover:bg-[#d97724]/80 z-20"
                    />
                  </div>
                );
              })}
            </div>

            {/* A1 · Voiceover Track */}
            <div className="h-[44px] border-b border-[#272b32] relative bg-[#111316]">
              {ranges.map((r) => {
                const script = r.scene.voiceover.script.trim();
                if (!script && !r.scene.voiceover.audioUrl) return null;
                const fit = evaluateVoiceoverFit(r.scene);
                const clipStart = r.startSec + r.scene.voiceover.startOffsetSec;
                const clipDur = Math.max(0.8, r.scene.voiceover.actualDurationSec || fit.estimatedSec);
                const bars =
                  r.scene.voiceover.waveform && r.scene.voiceover.waveform.length > 0
                    ? r.scene.voiceover.waveform
                    : buildScriptPacingEnvelope(script, 28);
                const isOverflow = fit.status === 'overflow';
                const isRendered = Boolean(r.scene.voiceover.audioUrl);
                return (
                  <button
                    key={`vo-${r.scene.id}`}
                    type="button"
                    onClick={() => onSelectScene(r.scene.id, true)}
                    style={{
                      left: `${clipStart * pxPerSec}px`,
                      width: `${Math.max(30, clipDur * pxPerSec)}px`,
                    }}
                    title={`${isRendered ? 'Synthesized/uploaded audio' : 'Script pacing preview (not yet synthesized)'}: ${script}`}
                    className={`absolute top-1 bottom-1 rounded-sm border px-1.5 flex items-center overflow-hidden text-left transition-colors ${
                      isOverflow
                        ? 'bg-[#3b1c1e] border-[#f87171]'
                        : isRendered
                          ? 'bg-[#1a2b28] border-[#3d7a6c]'
                          : 'bg-[#1e232b] border-[#38414f]'
                    } ${project.voTrack.muted ? 'opacity-35' : ''}`}
                  >
                    <div className="absolute inset-x-1 bottom-1 top-1 flex items-center gap-[1px] opacity-30 pointer-events-none">
                      {bars.slice(0, 42).map((b, i) => (
                        <div
                          key={i}
                          className={`flex-1 rounded-[1px] ${
                            isOverflow ? 'bg-[#f87171]' : isRendered ? 'bg-[#4ade80]' : 'bg-[#8b9bb0]'
                          }`}
                          style={{ height: `${Math.round(b * 85)}%` }}
                        />
                      ))}
                    </div>
                    <span className="relative z-10 text-[10px] font-medium text-[#eceef2] truncate flex items-center gap-1 bg-[#111316]/55 px-1 rounded-[2px]">
                      {isOverflow && <AlertTriangle className="w-2.5 h-2.5 text-[#f87171] shrink-0" />}
                      {script || 'Voiceover clip'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* A2 · Music Bed Track */}
            <div className="h-[44px] border-b border-[#272b32] relative bg-[#111316]">
              <div
                style={{ width: `${Math.max(120, totalDur * pxPerSec)}px` }}
                className={`absolute top-1 bottom-1 left-0 bg-[#1a212b] border border-[#324052] rounded-sm overflow-hidden ${
                  project.musicTrack.muted ? 'opacity-35' : ''
                }`}
              >
                <svg
                  className="w-full h-full block"
                  viewBox={`0 0 ${Math.max(120, totalDur * pxPerSec)} 44`}
                  preserveAspectRatio="none"
                >
                  <polygon points={musicEnvelopePath} fill="rgba(122, 162, 210, 0.25)" />
                  <polyline
                    points={musicEnvelopePath.replace(/^0,42\s*/, '').replace(/\s*[\d.]+,42$/, '')}
                    fill="none"
                    stroke="rgba(147, 182, 224, 0.72)"
                    strokeWidth="1.2"
                  />
                </svg>
                <div className="absolute top-1 left-1.5 text-[10px] text-[#d5dfeb] pointer-events-none flex items-center gap-2 bg-[#131922]/85 px-1.5 py-0.5 rounded-[2px]">
                  <span className="font-medium truncate max-w-[260px]">{project.musicTrack.title}</span>
                  <span className="font-mono text-[9px] text-[#9eb1c9] tabular-nums">
                    {project.musicTrack.bpm} BPM · Duck {project.voTrack.duckingDb}dB
                  </span>
                </div>
              </div>
            </div>

            {/* A3 · SFX Cues Track */}
            <div className="h-[44px] border-b border-[#272b32] relative bg-[#111316]">
              {project.sfxCues.map((cue) => {
                const isSelected = cue.id === selectedSfxId;
                return (
                  <button
                    key={cue.id}
                    type="button"
                    onClick={() => {
                      onSelectSfx(cue);
                      onSeek(cue.timeSec);
                    }}
                    style={{
                      left: `${cue.timeSec * pxPerSec}px`,
                      width: `${Math.max(46, cue.durationSec * pxPerSec)}px`,
                    }}
                    className={`absolute top-1.5 bottom-1.5 rounded-sm border px-1.5 flex items-center text-left overflow-hidden transition-colors ${
                      isSelected
                        ? 'bg-[#362717] border-[#d97724] text-[#eceef2]'
                        : 'bg-[#25221e] border-[#4f4434] text-[#d5cab9] hover:border-[#78674f]'
                    } ${project.sfxTrack.muted ? 'opacity-35' : ''}`}
                    title={`${cue.label} @ ${cue.timeSec.toFixed(1)}s`}
                  >
                    <span className="text-[10px] truncate">{cue.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface TrackHeaderRowProps {
  label: string;
  icon: React.ReactNode;
  gainDb: number;
  muted: boolean;
  solo: boolean;
  onMute: () => void;
  onSolo: () => void;
}

function TrackHeaderRow({ label, icon, gainDb, muted, solo, onMute, onSolo }: TrackHeaderRowProps) {
  return (
    <div className="h-[44px] border-b border-[#272b32] flex flex-col justify-center px-2 gap-1">
      <div className="flex items-center justify-between gap-1">
        <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-[#c7cdd6] truncate">
          <span className="text-[#707885] shrink-0">{icon}</span>
          <span className="truncate">{label}</span>
        </span>
      </div>
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onMute}
            aria-label={`Mute ${label}`}
            aria-pressed={muted}
            className={`w-5 h-4 text-[9px] font-mono rounded-[2px] border transition-colors ${
              muted
                ? 'bg-[#3f2022] border-[#f87171] text-[#f87171]'
                : 'bg-[#1c1f24] border-[#2d323b] text-[#8b939e] hover:text-[#eceef2]'
            }`}
          >
            M
          </button>
          <button
            type="button"
            onClick={onSolo}
            aria-label={`Solo ${label}`}
            aria-pressed={solo}
            className={`w-5 h-4 text-[9px] font-mono rounded-[2px] border transition-colors ${
              solo
                ? 'bg-[#382914] border-[#d97724] text-[#d97724]'
                : 'bg-[#1c1f24] border-[#2d323b] text-[#8b939e] hover:text-[#eceef2]'
            }`}
          >
            S
          </button>
        </div>
        <span className="text-[9px] font-mono tabular-nums text-[#707885]">
          {gainDb > 0 ? `+${gainDb.toFixed(0)}` : gainDb.toFixed(0)}dB
        </span>
      </div>
    </div>
  );
}
