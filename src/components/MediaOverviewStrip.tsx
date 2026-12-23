import { useMemo } from 'react';
import type { ProductionProject } from '../types/studio';
import {
  computeSceneRanges,
  computeTotalDuration,
  evaluateVoiceoverFit,
  formatShortDuration,
} from '../utils/timecode';

interface MediaOverviewStripProps {
  project: ProductionProject;
  selectedSceneId: string;
  onSelectScene: (sceneId: string, jumpToStart?: boolean) => void;
  onToggleTrackMute: (track: 'vo' | 'music') => void;
  onOpenAudioSettings: () => void;
}

export function MediaOverviewStrip({
  project,
  selectedSceneId,
  onSelectScene,
  onToggleTrackMute,
  onOpenAudioSettings,
}: MediaOverviewStripProps) {
  const ranges = useMemo(() => computeSceneRanges(project.scenes), [project.scenes]);
  const totalDur = computeTotalDuration(project.scenes);
  const voReadyCount = project.scenes.filter((s) => s.voiceover.source !== 'script-only').length;
  const scriptedVoCount = project.scenes.filter((s) => s.voiceover.script.trim().length > 0).length;

  return (
    <section
      aria-label="Scenes and audio tracks"
      className="shrink-0 bg-[#141619] border-t border-[#23272e] flex flex-col select-none"
    >
      {/* Scenes row */}
      <div className="px-4 pt-3 pb-2.5 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-[#7c8593]">
          <span className="font-medium text-[#b5bcc7]">Scenes</span>
          <span className="font-mono tabular-nums">
            {project.scenes.length} shots · {totalDur.toFixed(1)}s
            {project.settings.aspectRatio ? ` · ${project.settings.aspectRatio}` : ''}
          </span>
        </div>

        <div className="grid grid-flow-col auto-cols-[minmax(148px,1fr)] gap-2 overflow-x-auto pb-1">
          {ranges.map((r) => {
            const isSelected = r.scene.id === selectedSceneId;
            const fit = evaluateVoiceoverFit(r.scene);
            const hasVoAudio = r.scene.voiceover.source !== 'script-only';
            return (
              <button
                key={r.scene.id}
                type="button"
                onClick={() => onSelectScene(r.scene.id, true)}
                className={`group text-left flex flex-col overflow-hidden transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#eceef2] ${
                  isSelected ? 'ring-1 ring-[#d97724]' : 'hover:bg-[#1c1f25]'
                }`}
              >
                <div className="relative h-[74px] w-full bg-[#0e1013] overflow-hidden">
                  {r.scene.mediaUrl && r.scene.mediaType === 'image' ? (
                    <img
                      src={r.scene.mediaUrl}
                      alt={r.scene.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] text-[#5c6470]">
                      {r.scene.mediaType === 'video' ? 'Video clip' : 'No visual'}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/85 to-transparent" />
                  <div className="absolute bottom-1 left-2 right-2 flex items-center justify-between font-mono tabular-nums text-[10px] text-[#eceef2]">
                    <span>{String(r.index + 1).padStart(2, '0')}</span>
                    <span>{formatShortDuration(r.scene.durationSec)}</span>
                  </div>
                </div>
                <div className="py-1.5 px-1.5 bg-[#111317] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#d8dde6] truncate">{r.scene.title}</span>
                  <span
                    className={`text-[10px] font-mono shrink-0 ${
                      r.scene.assetBroken
                        ? 'text-[#f87171]'
                        : fit.status === 'overflow'
                          ? 'text-[#f87171]'
                          : hasVoAudio
                            ? 'text-[#8fd1a6]'
                            : 'text-[#636b77]'
                    }`}
                  >
                    {r.scene.assetBroken ? 'Missing' : hasVoAudio ? 'VO' : 'Draft'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Separate Voiceover & Music summary rows */}
      <div className="grid grid-cols-1 sm:grid-cols-2 border-t border-[#1f2329] divide-y sm:divide-y-0 sm:divide-x divide-[#1f2329] text-[11px]">
        <div className="h-9 px-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onOpenAudioSettings}
            className="flex items-center gap-2 min-w-0 text-left hover:text-white transition-colors"
          >
            <span className="font-medium text-[#b5bcc7] shrink-0">Voiceover</span>
            <span className="text-[#6e7682] font-mono tabular-nums truncate">
              {project.voTrack.voice} · {voReadyCount}/{scriptedVoCount} generated
            </span>
          </button>
          <button
            type="button"
            onClick={() => onToggleTrackMute('vo')}
            aria-label={project.voTrack.muted ? 'Unmute voiceover' : 'Mute voiceover'}
            className={`font-mono text-[10px] shrink-0 transition-colors ${
              project.voTrack.muted ? 'text-[#f87171]' : 'text-[#7c8593] hover:text-[#eceef2]'
            }`}
          >
            {project.voTrack.muted ? 'Muted' : `${project.voTrack.gainDb.toFixed(0)} dB`}
          </button>
        </div>

        <div className="h-9 px-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onOpenAudioSettings}
            className="flex items-center gap-2 min-w-0 text-left hover:text-white transition-colors"
          >
            <span className="font-medium text-[#b5bcc7] shrink-0">Music</span>
            <span className="text-[#6e7682] truncate">
              {project.musicTrack.title}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onToggleTrackMute('music')}
            aria-label={project.musicTrack.muted ? 'Unmute music' : 'Mute music'}
            className={`font-mono text-[10px] shrink-0 transition-colors ${
              project.musicTrack.muted ? 'text-[#f87171]' : 'text-[#7c8593] hover:text-[#eceef2]'
            }`}
          >
            {project.musicTrack.muted ? 'Muted' : `${project.musicTrack.bpm} BPM · ${project.musicTrack.gainDb.toFixed(0)} dB`}
          </button>
        </div>
      </div>
    </section>
  );
}
