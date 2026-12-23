import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, LayoutGrid } from 'lucide-react';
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
  showGuides: boolean;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onToggleGuides: () => void;
  onToggleMasterMute: () => void;
  onChangeMasterGain: (db: number) => void;
  onAssetError: (sceneId: string, broken: boolean) => void;
}

export function PreviewMonitor({
  project,
  playheadSec,
  isPlaying,
  showGuides,
  onTogglePlay,
  onSeek,
  onToggleGuides,
  onToggleMasterMute,
  onChangeMasterGain,
  onAssetError,
}: PreviewMonitorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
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

  const scaleFactor = Math.min(1, 1280 / Math.max(targetW, targetH));
  const canvasW = Math.round(targetW * scaleFactor);
  const canvasH = Math.round(targetH * scaleFactor);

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
          vid.onerror = () => onAssetError(scene.id, true);
          vid.src = scene.mediaUrl;
        }
      } else if (!cache.images.has(scene.mediaUrl)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          cache.images.set(scene.mediaUrl, img);
          if (scene.assetBroken) onAssetError(scene.id, false);
          setCacheVersion((v) => v + 1);
        };
        img.onerror = () => onAssetError(scene.id, true);
        img.src = scene.mediaUrl;
      }
    });
  }, [project.scenes, onAssetError]);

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
      aria-label="Video preview"
      className="flex flex-col flex-1 min-w-0 min-h-0 bg-[#0b0c0e]"
    >
      {/* Video canvas area */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-5 gap-3 overflow-hidden">
        <div
          className="relative flex items-center justify-center max-w-full max-h-full bg-black"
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
            <div className="absolute inset-0 flex items-center justify-center bg-black/90 text-center p-4">
              <div>
                <p className="text-[12px] font-medium text-[#f87171]">Media failed to load</p>
                <p className="text-[11px] text-[#8b939e] mt-1">
                  Upload or replace this scene’s image or video.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Hairline output meter */}
        <div
          className="hidden md:flex flex-col justify-end h-full max-h-[240px] w-1 shrink-0 bg-[#181b20]"
          aria-label="Audio output level"
        >
          <div
            className="w-full transition-[height] duration-75"
            style={{
              height: `${Math.round(meterLevel * 100)}%`,
              backgroundColor:
                meterLevel > 0.92 ? '#f87171' : meterLevel > 0.72 ? '#e8a44c' : '#58b37a',
            }}
          />
        </div>
      </div>

      {/* Simple enterprise playback bar */}
      <div className="h-11 shrink-0 flex items-center gap-3 px-4 bg-[#141619] border-t border-[#23272e]">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="h-8 w-8 shrink-0 flex items-center justify-center text-[#eceef2] hover:text-white transition-colors"
        >
          {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>

        <span className="font-mono tabular-nums text-[11px] text-[#eceef2] shrink-0" data-testid="timecode-current">
          {formatTimecode(playheadSec, project.settings.frameRate)}
        </span>

        <input
          type="range"
          aria-label="Playback position"
          min={0}
          max={Math.max(0.1, totalDur)}
          step={1 / Math.max(1, project.settings.frameRate)}
          value={Math.min(playheadSec, totalDur)}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="studio-slider flex-1 cursor-pointer min-w-0"
        />

        <span className="hidden sm:inline font-mono tabular-nums text-[11px] text-[#6e7682] shrink-0">
          {formatTimecode(totalDur, project.settings.frameRate)}
        </span>

        <button
          type="button"
          onClick={onToggleGuides}
          aria-label="Toggle framing guides"
          aria-pressed={showGuides}
          title="Safe-area guides"
          className={`hidden sm:flex h-7 w-7 items-center justify-center transition-colors shrink-0 ${
            showGuides ? 'text-[#d97724]' : 'text-[#707885] hover:text-[#eceef2]'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleMasterMute}
          aria-label={project.settings.masterMuted ? 'Unmute audio' : 'Mute audio'}
          className={`h-8 w-8 shrink-0 flex items-center justify-center transition-colors ${
            project.settings.masterMuted ? 'text-[#f87171]' : 'text-[#9ea6b2] hover:text-[#eceef2]'
          }`}
        >
          {project.settings.masterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>

        <input
          type="range"
          aria-label="Master volume"
          min={-24}
          max={3}
          step={0.5}
          value={project.settings.masterGainDb}
          onChange={(e) => onChangeMasterGain(Number(e.target.value))}
          className="hidden md:block studio-slider w-16 cursor-pointer shrink-0"
          title={`Output: ${project.settings.masterGainDb.toFixed(1)} dB`}
        />
      </div>
    </section>
  );
}
