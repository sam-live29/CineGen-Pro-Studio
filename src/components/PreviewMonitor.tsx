import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Repeat,
  Volume2,
  VolumeX,
  Grid,
} from 'lucide-react';
import type { ProductionProject } from '../types/studio';
import {
  computeSceneRanges,
  computeTotalDuration,
  findSceneAtTime,
  formatTimecode,
  parseResolution,
} from '../utils/timecode';
import { MediaElementCache, renderFrameToCanvas } from '../utils/exporter';
import { sharedAudioScheduler } from '../utils/audioEngine';

interface PreviewMonitorProps {
  project: ProductionProject;
  playheadSec: number;
  isPlaying: boolean;
  loopEnabled: boolean;
  showGuides: boolean;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onStepFrame: (deltaFrames: number) => void;
  onJumpScene: (delta: number) => void;
  onToggleLoop: () => void;
  onToggleGuides: () => void;
  onToggleMasterMute: () => void;
  onChangeMasterGain: (db: number) => void;
  onAssetError: (sceneId: string, broken: boolean) => void;
}

export function PreviewMonitor({
  project,
  playheadSec,
  isPlaying,
  loopEnabled,
  showGuides,
  onTogglePlay,
  onSeek,
  onStepFrame,
  onJumpScene,
  onToggleLoop,
  onToggleGuides,
  onToggleMasterMute,
  onChangeMasterGain,
  onAssetError,
}: PreviewMonitorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const mediaCacheRef = useRef<MediaElementCache>({ images: new Map(), videos: new Map() });
  const [cacheVersion, setCacheVersion] = useState(0);
  const [meterLevel, setMeterLevel] = useState(0);

  const totalDur = computeTotalDuration(project.scenes);
  const ranges = computeSceneRanges(project.scenes);
  const activeRange = findSceneAtTime(ranges, playheadSec);
  const { width: targetW, height: targetH } = parseResolution(
    project.settings.resolution,
    project.settings.aspectRatio
  );

  // Preview resolution capped at 1280px longest edge for crisp fast 60fps canvas rendering
  const scaleFactor = Math.min(1, 1280 / Math.max(targetW, targetH));
  const canvasW = Math.round(targetW * scaleFactor);
  const canvasH = Math.round(targetH * scaleFactor);

  // Preload / sync images and videos whenever scene URLs change
  useEffect(() => {
    const cache = mediaCacheRef.current;
    project.scenes.forEach((scene) => {
      if (!scene.mediaUrl) return;
      if (scene.mediaType === 'video') {
        if (!cache.videos.has(scene.mediaUrl)) {
          const vid = document.createElement('video');
          vid.crossOrigin = 'anonymous';
          vid.muted = true;
          vid.playsInline = true;
          vid.preload = 'auto';
          vid.onloadeddata = () => {
            cache.videos.set(scene.mediaUrl, vid);
            if (scene.assetBroken) onAssetError(scene.id, false);
            setCacheVersion((v) => v + 1);
          };
          vid.onerror = () => {
            onAssetError(scene.id, true);
          };
          vid.src = scene.mediaUrl;
        }
      } else {
        if (!cache.images.has(scene.mediaUrl)) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            cache.images.set(scene.mediaUrl, img);
            if (scene.assetBroken) onAssetError(scene.id, false);
            setCacheVersion((v) => v + 1);
          };
          img.onerror = () => {
            onAssetError(scene.id, true);
          };
          img.src = scene.mediaUrl;
        }
      }
    });
  }, [project.scenes, onAssetError]);

  // Sync video element currentTime & render compositor frame
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (activeRange && activeRange.scene.mediaType === 'video') {
      const vid = mediaCacheRef.current.videos.get(activeRange.scene.mediaUrl);
      if (vid && vid.readyState >= 2) {
        const localT = Math.max(0, playheadSec - activeRange.startSec);
        const targetVidT = vid.duration > 0 ? localT % vid.duration : 0;
        if (Math.abs(vid.currentTime - targetVidT) > (isPlaying ? 0.25 : 0.04)) {
          vid.currentTime = targetVidT;
        }
      }
    }

    renderFrameToCanvas(ctx, project, playheadSec, canvasW, canvasH, mediaCacheRef.current, showGuides);
  }, [project, playheadSec, canvasW, canvasH, showGuides, cacheVersion, activeRange, isPlaying]);

  // Real Web Audio peak level meter during playback
  useEffect(() => {
    if (!isPlaying) {
      setMeterLevel(0);
      return;
    }
    let raf = 0;
    const data = new Uint8Array(128);
    const sample = () => {
      const analyser = sharedAudioScheduler.getAnalyser();
      if (analyser) {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const v = Math.abs(data[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        setMeterLevel(Math.min(1, peak * 2.2));
      }
      raf = requestAnimationFrame(sample);
    };
    raf = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  return (
    <section
      aria-label="Program monitor"
      className="flex flex-col flex-1 min-w-0 min-h-0 bg-[#0e0f11]"
    >
      {/* Monitor header metadata strip */}
      <div className="h-7 shrink-0 flex items-center justify-between px-3 border-b border-[#1d2026] text-[11px] text-[#8b939e]">
        <div className="flex items-center gap-2 min-w-0 truncate">
          <span className="font-medium text-[#c7cdd6]">Program</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {project.settings.aspectRatio}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {project.settings.resolution}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{project.settings.frameRate} fps</span>
        </div>
        {activeRange && (
          <div className="hidden sm:flex items-center gap-2 font-mono tabular-nums text-[10px] text-[#707885] shrink-0">
            <span>
              Scene {String(activeRange.index + 1).padStart(2, '0')} / {String(project.scenes.length).padStart(2, '0')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#a3aab5] max-w-[160px] truncate font-sans">
              {activeRange.scene.title}
            </span>
          </div>
        )}
      </div>

      {/* Centered Aspect-Accurate Video Canvas + Live Output Meter */}
      <div
        ref={containerRef}
        className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 gap-3 relative overflow-hidden"
      >
        <div
          className="relative flex items-center justify-center max-w-full max-h-full bg-[#070809] border border-[#272b32]"
          style={{
            aspectRatio: `${targetW} / ${targetH}`,
            height: targetH > targetW ? '100%' : undefined,
            width: targetW >= targetH ? '100%' : undefined,
          }}
        >
          <canvas
            ref={canvasRef}
            data-testid="program-canvas"
            width={canvasW}
            height={canvasH}
            onClick={onTogglePlay}
            className="w-full h-full block cursor-pointer"
          />
          {activeRange?.scene.assetBroken && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#0e0f11]/90 text-center p-4">
              <div>
                <p className="text-[12px] font-medium text-[#f87171]">Broken media asset</p>
                <p className="text-[11px] text-[#8b939e] mt-1">
                  Replace this scene’s image or video in the Scene inspector.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Restrained vertical live audio peak meter (desktop) */}
        <div
          className="hidden md:flex flex-col items-center justify-end h-full max-h-[260px] w-2.5 shrink-0 bg-[#15171a] border border-[#272b32] p-[1px]"
          aria-label="Master audio output meter"
          title="Live output level"
        >
          <div className="w-full flex-1 flex items-end overflow-hidden">
            <div
              className="w-full transition-[height] duration-75"
              style={{
                height: `${Math.round(meterLevel * 100)}%`,
                backgroundColor:
                  meterLevel > 0.92 ? '#f87171' : meterLevel > 0.72 ? '#f59e0b' : '#4ade80',
              }}
            />
          </div>
        </div>
      </div>

      {/* Scrub hairline bar (mobile friendly quick seek) */}
      <div className="px-3 pb-1 shrink-0">
        <input
          type="range"
          aria-label="Scrub timeline position"
          min={0}
          max={Math.max(0.1, totalDur)}
          step={1 / Math.max(1, project.settings.frameRate)}
          value={Math.min(playheadSec, totalDur)}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="studio-slider w-full cursor-pointer"
        />
      </div>

      {/* Transport & SMPTE Timecode Bar */}
      <div className="h-11 sm:h-10 shrink-0 flex items-center justify-between gap-2 px-3 bg-[#15171a] border-t border-[#272b32]">
        {/* Left: Current Timecode */}
        <div className="flex items-center gap-2 font-mono tabular-nums text-[12px] sm:text-[13px] min-w-0">
          <span className="text-[#eceef2] font-medium" data-testid="timecode-current">
            {formatTimecode(playheadSec, project.settings.frameRate)}
          </span>
          <span className="hidden sm:inline text-[#707885] text-[11px]">
            / {formatTimecode(totalDur, project.settings.frameRate)}
          </span>
        </div>

        {/* Center: Transport controls */}
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={() => onJumpScene(-1)}
            aria-label="Previous scene"
            title="Previous scene"
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e] transition-colors"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            aria-label="Step back one frame"
            title="Previous frame (Left Arrow)"
            className="hidden sm:flex h-7 w-7 items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause playback' : 'Play timeline'}
            title="Play / Pause (Space)"
            className="h-9 w-11 sm:h-7 sm:w-9 flex items-center justify-center rounded-sm bg-[#23272e] hover:bg-[#2f3540] border border-[#363c46] text-[#eceef2] transition-colors"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(1)}
            aria-label="Step forward one frame"
            title="Next frame (Right Arrow)"
            className="hidden sm:flex h-7 w-7 items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e] transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onJumpScene(1)}
            aria-label="Next scene"
            title="Next scene"
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-sm text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e] transition-colors"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right: Loop, Safe Guides, Master Mute & Gain */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLoop}
            aria-label="Toggle loop playback"
            title="Loop playback"
            aria-pressed={loopEnabled}
            className={`hidden sm:flex h-7 w-7 items-center justify-center rounded-sm transition-colors ${
              loopEnabled ? 'text-[#d97724] bg-[#23272e]' : 'text-[#707885] hover:text-[#eceef2] hover:bg-[#23272e]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleGuides}
            aria-label="Toggle safe-area guides"
            title="Title-safe and rule-of-thirds guides"
            aria-pressed={showGuides}
            className={`hidden sm:flex h-7 w-7 items-center justify-center rounded-sm transition-colors ${
              showGuides ? 'text-[#d97724] bg-[#23272e]' : 'text-[#707885] hover:text-[#eceef2] hover:bg-[#23272e]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleMasterMute}
            aria-label={project.settings.masterMuted ? 'Unmute master audio' : 'Mute master audio'}
            className={`h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-sm transition-colors ${
              project.settings.masterMuted ? 'text-[#f87171] bg-[#23272e]' : 'text-[#a3aab5] hover:text-[#eceef2] hover:bg-[#23272e]'
            }`}
          >
            {project.settings.masterMuted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>
          <input
            type="range"
            aria-label="Master volume dB"
            min={-24}
            max={3}
            step={0.5}
            value={project.settings.masterGainDb}
            onChange={(e) => onChangeMasterGain(Number(e.target.value))}
            className="hidden md:block studio-slider w-16 cursor-pointer"
            title={`Master gain: ${project.settings.masterGainDb.toFixed(1)} dB`}
          />
        </div>
      </div>
    </section>
  );
}
