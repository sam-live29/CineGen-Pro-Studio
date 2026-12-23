import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  MoreVertical,
  Download,
  Gauge,
  Repeat,
  ChevronRight,
  ChevronLeft,
  Check,
  Loader2,
} from 'lucide-react';
import type { ProductionProject } from '../types/studio';
import {
  computeSceneRanges,
  computeTotalDuration,
  findSceneAtTime,
  formatClockTime,
  parseResolution,
} from '../utils/timecode';
import { computeFittedStageRect, type StageRect } from '../utils/stageFit';
import { MediaElementCache, detectExportCapabilities, renderFrameToCanvas } from '../utils/exporter';

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

interface VideoGroundProps {
  project: ProductionProject;
  playheadSec: number;
  isPlaying: boolean;
  muted: boolean;
  playbackRate: number;
  loop: boolean;
  downloadProgress: number | null;
  downloadError: string | null;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onToggleMute: () => void;
  onChangePlaybackRate: (rate: number) => void;
  onToggleLoop: () => void;
  onDownload: () => void;
}

export function VideoGround({
  project,
  playheadSec,
  isPlaying,
  muted,
  playbackRate,
  loop,
  downloadProgress,
  downloadError,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onChangePlaybackRate,
  onToggleLoop,
  onDownload,
}: VideoGroundProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaCacheRef = useRef<MediaElementCache>({ images: new Map(), videos: new Map() });
  const [cacheVersion, setCacheVersion] = useState(0);
  const [stageRect, setStageRect] = useState<StageRect>({ width: 0, height: 0 });
  const [controlsVisible, setControlsVisible] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuView, setMenuView] = useState<'root' | 'speed'>('root');

  const exportCaps = useMemo(() => detectExportCapabilities(), []);

  const { width: targetW, height: targetH } = useMemo(
    () => parseResolution(project.settings.resolution, project.settings.aspectRatio),
    [project.settings.resolution, project.settings.aspectRatio]
  );

  const totalDur = useMemo(() => computeTotalDuration(project.scenes), [project.scenes]);
  const ranges = useMemo(() => computeSceneRanges(project.scenes), [project.scenes]);
  const activeRange = useMemo(() => findSceneAtTime(ranges, playheadSec), [ranges, playheadSec]);
  const hasScenes = project.scenes.length > 0 && totalDur > 0;

  const scaleFactor = Math.min(1, 1920 / Math.max(targetW, targetH));
  const canvasW = Math.round(targetW * scaleFactor);
  const canvasH = Math.round(targetH * scaleFactor);

  // Compute exact pixel-fitted stage rectangle on every resize so the frame
  // never stretches, squashes, or bends inside any viewport or custom iframe.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateRect = () => {
      if (document.fullscreenElement === frameRef.current) return;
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

  // Sync fullscreen state with browser.
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === frameRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Close 3-dots menu on outside click or Escape key.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setMenuView('root');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setMenuOpen(false);
        setMenuView('root');
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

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
    if (project.brand.logoDataUrl && !cache.images.has(project.brand.logoDataUrl)) {
      const logoImg = new Image();
      logoImg.crossOrigin = 'anonymous';
      logoImg.onload = () => {
        cache.images.set(project.brand.logoDataUrl!, logoImg);
        setCacheVersion((v) => v + 1);
      };
      logoImg.src = project.brand.logoDataUrl;
    }
  }, [project.scenes, project.brand.logoDataUrl, hasScenes]);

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

  const handleToggleFullscreen = () => {
    const frameEl = frameRef.current;
    if (!frameEl) return;
    if (document.fullscreenElement === frameEl) {
      document.exitFullscreen?.().catch(() => {});
    } else if (frameEl.requestFullscreen) {
      frameEl.requestFullscreen().catch(() => {});
    }
  };

  // F shortcut toggles fullscreen cleanly without colliding with menu state.
  useEffect(() => {
    if (!hasScenes) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasScenes]);

  const isDownloading = downloadProgress !== null;
  const showControls = hasScenes && (!isPlaying || controlsVisible || menuOpen || isDownloading);
  const compact = stageRect.width > 0 && stageRect.width < 430;
  const shortFrame = stageRect.height > 0 && stageRect.height < 260;
  const progressPct = totalDur > 0 ? Math.max(0, Math.min(100, (playheadSec / totalDur) * 100)) : 0;
  const speedLabel = playbackRate === 1 ? 'Normal' : `${playbackRate}`;

  const frameStyle = isFullscreen
    ? { width: '100vw', height: '100vh' }
    : stageRect.width > 0 && stageRect.height > 0
      ? { width: `${stageRect.width}px`, height: `${stageRect.height}px` }
      : { aspectRatio: `${targetW} / ${targetH}`, maxWidth: '100%', maxHeight: '100%' };

  return (
    <main
      ref={containerRef}
      aria-label="Video stage"
      className="fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#07080a] flex items-center justify-center select-none"
    >
      <div
        ref={frameRef}
        data-testid="video-frame"
        data-aspect={project.settings.aspectRatio}
        style={frameStyle}
        onPointerEnter={() => setControlsVisible(true)}
        onPointerLeave={() => {
          if (!menuOpen) setControlsVisible(false);
        }}
        onFocus={() => setControlsVisible(true)}
        className={`relative shrink-0 overflow-hidden bg-[#0c0d10] ${
          isFullscreen ? '' : 'ring-1 ring-white/[0.08]'
        }`}
      >
        {hasScenes ? (
          <>
            <canvas
              ref={canvasRef}
              data-testid="program-canvas"
              width={canvasW}
              height={canvasH}
              onClick={() => {
                if (menuOpen) {
                  setMenuOpen(false);
                  setMenuView('root');
                } else {
                  onTogglePlay();
                }
              }}
              className="w-full h-full block cursor-pointer"
            />

            {/* Standard browser HTML5 <video> player control bar */}
            <div
              data-testid="player-controls"
              className={`absolute inset-x-0 bottom-0 flex flex-col justify-end transition-opacity duration-200 ${
                compact ? 'px-1.5 pb-1 pt-2.5' : 'px-3.5 pb-2.5 pt-9'
              } bg-gradient-to-t from-black/78 via-black/42 to-transparent ${
                showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              {/* Action row: Play, M:SS / M:SS, (inline scrubber when compact), Mute, Fullscreen, 3-dots menu */}
              <div className={`flex items-center justify-between ${compact ? 'gap-1' : 'gap-2'}`}>
                <div className={`flex items-center ${compact ? 'gap-1 shrink-0' : 'gap-2.5 min-w-0'}`}>
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className={`${
                      compact ? 'h-6 w-6' : 'h-8 w-8'
                    } shrink-0 rounded-full flex items-center justify-center text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white/80 transition-colors cursor-pointer`}
                  >
                    {isPlaying ? (
                      <Pause className={`${compact ? 'w-3 h-3' : 'w-4 h-4'} fill-current`} />
                    ) : (
                      <Play className={`${compact ? 'w-3 h-3' : 'w-4 h-4'} fill-current ml-0.5`} />
                    )}
                  </button>

                  <span
                    data-testid="player-time"
                    className={`tabular-nums text-white whitespace-nowrap drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)] ${
                      compact ? 'text-[10px]' : 'text-[13px]'
                    }`}
                  >
                    <span>{formatClockTime(playheadSec)}</span>
                    <span className="text-white/75"> / {formatClockTime(totalDur)}</span>
                  </span>
                </div>

                {compact && (
                  <div className="flex-1 min-w-[48px] px-1">
                    <input
                      type="range"
                      aria-label="Playback position"
                      min={0}
                      max={Math.max(0.1, totalDur)}
                      step={1 / Math.max(1, project.settings.frameRate)}
                      value={Math.min(playheadSec, totalDur)}
                      onChange={(e) => onSeek(Number(e.target.value))}
                      style={{ '--progress': `${progressPct}%` } as React.CSSProperties}
                      className="browser-video-scrubber block"
                    />
                  </div>
                )}

                <div className={`flex items-center shrink-0 ${compact ? 'gap-0.5' : 'gap-1'}`}>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                    className={`${
                      compact ? 'h-6 w-6' : 'h-8 w-8'
                    } rounded-full flex items-center justify-center text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white/80 transition-colors cursor-pointer`}
                  >
                    {muted ? (
                      <VolumeX className={compact ? 'w-3 h-3' : 'w-[18px] h-[18px]'} />
                    ) : (
                      <Volume2 className={compact ? 'w-3 h-3' : 'w-[18px] h-[18px]'} />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleFullscreen}
                    aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                    className={`${
                      compact ? 'h-6 w-6' : 'h-8 w-8'
                    } rounded-full flex items-center justify-center text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white/80 transition-colors cursor-pointer`}
                  >
                    {isFullscreen ? (
                      <Minimize className={compact ? 'w-3 h-3' : 'w-[18px] h-[18px]'} />
                    ) : (
                      <Maximize className={compact ? 'w-3 h-3' : 'w-[18px] h-[18px]'} />
                    )}
                  </button>

                  {/* 3-dots overflow menu anchor */}
                  <div ref={menuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen((open) => {
                          if (!open) setMenuView('root');
                          return !open;
                        });
                      }}
                      aria-label="More options"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      className={`${
                        compact ? 'h-6 w-6' : 'h-8 w-8'
                      } rounded-full flex items-center justify-center text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white/80 transition-colors cursor-pointer ${
                        menuOpen ? 'bg-white/20' : ''
                      }`}
                    >
                      <MoreVertical className={compact ? 'w-3 h-3' : 'w-[18px] h-[18px]'} />
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        aria-label="Video options"
                        className={`absolute right-0 bottom-full mb-2 z-20 min-w-[244px] rounded-lg bg-white text-[#202124] shadow-[0_8px_28px_rgba(0,0,0,0.32)] ring-1 ring-black/10 py-1.5 overflow-y-auto ${
                          shortFrame ? 'max-h-[140px]' : 'max-h-[320px]'
                        }`}
                      >
                        {menuView === 'root' ? (
                          <>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={!exportCaps.mediaRecorderSupported || isDownloading}
                              onClick={() => {
                                setMenuOpen(false);
                                onDownload();
                              }}
                              className="w-full px-3.5 py-2 flex items-center gap-3 text-[13px] text-left whitespace-nowrap hover:bg-black/[0.06] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            >
                              {isDownloading ? (
                                <Loader2 className="w-4 h-4 shrink-0 text-[#5f6368] animate-spin" />
                              ) : (
                                <Download className="w-4 h-4 shrink-0 text-[#5f6368]" />
                              )}
                              <span className="flex-1 truncate">
                                {isDownloading
                                  ? `Downloading ${Math.round(downloadProgress * 100)}%…`
                                  : exportCaps.mediaRecorderSupported
                                    ? 'Download'
                                    : 'Download unavailable'}
                              </span>
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => setMenuView('speed')}
                              className="w-full px-3.5 py-2 flex items-center gap-3 text-[13px] text-left whitespace-nowrap hover:bg-black/[0.06] transition-colors cursor-pointer"
                            >
                              <Gauge className="w-4 h-4 shrink-0 text-[#5f6368]" />
                              <span className="flex-1">Playback speed</span>
                              <span className="text-[12px] text-[#5f6368] tabular-nums ml-2">{speedLabel}</span>
                              <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#5f6368]" />
                            </button>

                            <button
                              type="button"
                              role="menuitemcheckbox"
                              aria-checked={loop}
                              onClick={() => {
                                onToggleLoop();
                                setMenuOpen(false);
                              }}
                              className="w-full px-3.5 py-2 flex items-center gap-3 text-[13px] text-left whitespace-nowrap hover:bg-black/[0.06] transition-colors cursor-pointer"
                            >
                              <Repeat className="w-4 h-4 shrink-0 text-[#5f6368]" />
                              <span className="flex-1">Loop</span>
                              {loop && <Check className="w-4 h-4 shrink-0 text-[#202124]" />}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => setMenuView('root')}
                              className="w-full px-3 py-2 mb-1 border-b border-black/[0.08] flex items-center gap-2 text-[13px] font-medium text-left whitespace-nowrap hover:bg-black/[0.05] transition-colors cursor-pointer"
                            >
                              <ChevronLeft className="w-4 h-4 shrink-0 text-[#5f6368]" />
                              <span>Playback speed</span>
                            </button>

                            {PLAYBACK_SPEEDS.map((rate) => {
                              const active = playbackRate === rate;
                              return (
                                <button
                                  key={rate}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={active}
                                  onClick={() => {
                                    onChangePlaybackRate(rate);
                                    setMenuOpen(false);
                                    setMenuView('root');
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-3 text-[13px] text-left whitespace-nowrap hover:bg-black/[0.06] transition-colors cursor-pointer"
                                >
                                  <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                                    {active && <Check className="w-4 h-4 text-[#202124]" />}
                                  </span>
                                  <span className="tabular-nums">{rate === 1 ? 'Normal' : rate}</span>
                                </button>
                              );
                            })}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Full-width native browser seek bar underneath action row on desktop/tablet */}
              {!compact && (
                <div className="mt-1 px-0.5">
                  <input
                    type="range"
                    aria-label="Playback position"
                    min={0}
                    max={Math.max(0.1, totalDur)}
                    step={1 / Math.max(1, project.settings.frameRate)}
                    value={Math.min(playheadSec, totalDur)}
                    onChange={(e) => onSeek(Number(e.target.value))}
                    style={{ '--progress': `${progressPct}%` } as React.CSSProperties}
                    className="browser-video-scrubber block"
                  />
                </div>
              )}
            </div>

            {downloadError && (
              <div
                role="alert"
                className="absolute top-3 right-3 max-w-[280px] rounded-md bg-black/80 px-3 py-2 text-[12px] text-white shadow-lg"
              >
                {downloadError}
              </div>
            )}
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
