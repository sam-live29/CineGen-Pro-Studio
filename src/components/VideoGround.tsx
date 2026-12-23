import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX } from 'lucide-react';
import type { ProductionProject } from '../types/studio';
import {
  computeSceneRanges,
  computeTotalDuration,
  findSceneAtTime,
  formatTimecode,
  parseResolution,
} from '../utils/timecode';
import { computeFittedStageRect, type StageRect } from '../utils/stageFit';
import { MediaElementCache, renderFrameToCanvas } from '../utils/exporter';

interface VideoGroundProps {
  project: ProductionProject;
  playheadSec: number;
  isPlaying: boolean;
  muted: boolean;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onToggleMute: () => void;
}

export function VideoGround({
  project,
  playheadSec,
  isPlaying,
  muted,
  onTogglePlay,
  onSeek,
  onToggleMute,
}: VideoGroundProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaCacheRef = useRef<MediaElementCache>({ images: new Map(), videos: new Map() });
  const [cacheVersion, setCacheVersion] = useState(0);
  const [stageRect, setStageRect] = useState<StageRect>({ width: 0, height: 0 });
  const [controlsVisible, setControlsVisible] = useState(false);

  const { width: targetW, height: targetH } = useMemo(
    () => parseResolution(project.settings.resolution, project.settings.aspectRatio),
    [project.settings.resolution, project.settings.aspectRatio]
  );

  const totalDur = useMemo(() => computeTotalDuration(project.scenes), [project.scenes]);
  const ranges = useMemo(() => computeSceneRanges(project.scenes), [project.scenes]);
  const activeRange = useMemo(() => findSceneAtTime(ranges, playheadSec), [ranges, playheadSec]);
  const hasScenes = project.scenes.length > 0 && totalDur > 0;

  const scaleFactor = Math.min(1, 1280 / Math.max(targetW, targetH));
  const canvasW = Math.round(targetW * scaleFactor);
  const canvasH = Math.round(targetH * scaleFactor);

  // Compute exact pixel-fitted stage rectangle on every resize so the frame
  // never stretches, squashes, or bends inside any viewport or custom iframe.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateRect = () => {
      const bounds = el.getBoundingClientRect();
      const pad = bounds.width < 480 || bounds.height < 360 ? 12 : 24;
      setStageRect(computeFittedStageRect(bounds.width, bounds.height, targetW, targetH, pad));
    };

    updateRect();
    const ro = new ResizeObserver(updateRect);
    ro.observe(el);
    window.addEventListener('orientationchange', updateRect);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', updateRect);
    };
  }, [targetW, targetH]);

  // Preload any generated images or videos referenced by project.scenes.
  useEffect(() => {
    if (!hasScenes) return;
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
            setCacheVersion((v) => v + 1);
          };
          vid.src = scene.mediaUrl;
        }
      } else if (!cache.images.has(scene.mediaUrl)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          cache.images.set(scene.mediaUrl, img);
          setCacheVersion((v) => v + 1);
        };
        img.src = scene.mediaUrl;
      }
    });
  }, [project.scenes, hasScenes]);

  // Render active frame when populated.
  useEffect(() => {
    if (!hasScenes) return;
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

    renderFrameToCanvas(ctx, project, playheadSec, canvasW, canvasH, mediaCacheRef.current, false);
  }, [project, playheadSec, canvasW, canvasH, cacheVersion, activeRange, isPlaying, hasScenes]);

  const showFloatingBar = hasScenes && (!isPlaying || controlsVisible);
  const compact = stageRect.width > 0 && stageRect.width < 360;

  return (
    <main
      ref={containerRef}
      aria-label="Video stage"
      className="fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#07080a] flex items-center justify-center select-none"
    >
      <div
        data-testid="video-frame"
        data-aspect={project.settings.aspectRatio}
        style={
          stageRect.width > 0 && stageRect.height > 0
            ? { width: `${stageRect.width}px`, height: `${stageRect.height}px` }
            : { aspectRatio: `${targetW} / ${targetH}`, maxWidth: '100%', maxHeight: '100%' }
        }
        onPointerEnter={() => setControlsVisible(true)}
        onPointerLeave={() => setControlsVisible(false)}
        className="relative shrink-0 overflow-hidden bg-[#0c0d10] ring-1 ring-white/[0.08]"
      >
        {hasScenes ? (
          <>
            <canvas
              ref={canvasRef}
              data-testid="program-canvas"
              width={canvasW}
              height={canvasH}
              onClick={onTogglePlay}
              className="w-full h-full block cursor-pointer"
            />

            {/* Minimal floating playback bar overlaid inside the frame (never pushes or distorts the frame) */}
            <div
              className={`absolute inset-x-0 bottom-0 flex items-center gap-2.5 px-3 py-2 bg-gradient-to-t from-black/80 via-black/35 to-transparent transition-opacity duration-200 ${
                showFloatingBar ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="h-7 w-7 shrink-0 flex items-center justify-center text-[#eceef2] hover:text-white transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>

              {!compact && (
                <span className="font-mono tabular-nums text-[10px] text-[#e2e6ed] shrink-0">
                  {formatTimecode(playheadSec, project.settings.frameRate)}
                </span>
              )}

              <input
                type="range"
                aria-label="Playback position"
                min={0}
                max={Math.max(0.1, totalDur)}
                step={1 / Math.max(1, project.settings.frameRate)}
                value={Math.min(playheadSec, totalDur)}
                onChange={(e) => onSeek(Number(e.target.value))}
                className="studio-slider flex-1 min-w-0 cursor-pointer"
              />

              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="h-7 w-7 shrink-0 flex items-center justify-center text-[#cfd5df] hover:text-white transition-colors"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </>
        ) : (
          /* Pure empty generation ground — zero controls, zero clutter */
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5">
            {/* Subtle corner registration marks */}
            <span aria-hidden="true" className="absolute top-3 left-3 w-3 h-3 border-t border-l border-white/20" />
            <span aria-hidden="true" className="absolute top-3 right-3 w-3 h-3 border-t border-r border-white/20" />
            <span aria-hidden="true" className="absolute bottom-3 left-3 w-3 h-3 border-b border-l border-white/20" />
            <span aria-hidden="true" className="absolute bottom-3 right-3 w-3 h-3 border-b border-r border-white/20" />

            <p className="font-mono tabular-nums text-[11px] sm:text-[12px] tracking-[0.06em] text-[#d8dde6]">
              {project.settings.aspectRatio} · {targetW}×{targetH} · {project.settings.frameRate} fps
            </p>
            <p className="mt-2 text-[11px] sm:text-[12px] text-[#6a7280] tracking-[0.01em]">
              Ready for video generation
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
