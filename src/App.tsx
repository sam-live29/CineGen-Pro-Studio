import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDefaultProject } from './data/defaultProject';
import { RESOLUTION_PRESETS, computeTotalDuration } from './utils/timecode';
import { resolveStageAspect } from './utils/stageFit';
import { sharedAudioScheduler } from './utils/audioEngine';
import { exportProjectVideo } from './utils/exporter';
import { VideoGround } from './components/VideoGround';

export default function App() {
  const baseProject = useMemo(() => createDefaultProject(), []);

  // Optional URL override (?aspect=16:9|9:16|1:1|4:5) for iframe embedding or quick ratio checks.
  const project = useMemo(() => {
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const aspect = resolveStageAspect(baseProject.settings.aspectRatio, search);
    if (aspect === baseProject.settings.aspectRatio) return baseProject;
    const preset = RESOLUTION_PRESETS[aspect][0];
    return {
      ...baseProject,
      settings: {
        ...baseProject.settings,
        aspectRatio: aspect,
        resolution: preset.label,
      },
    };
  }, [baseProject]);

  const totalDur = useMemo(() => computeTotalDuration(project.scenes), [project.scenes]);

  const initialTime = useMemo(() => {
    if (typeof window === 'undefined' || totalDur <= 0) return 0;
    const raw = Number(new URLSearchParams(window.location.search).get('t'));
    return Number.isFinite(raw) ? Math.max(0, Math.min(totalDur, raw)) : 0;
  }, [totalDur]);

  const [playheadSec, setPlayheadSec] = useState(initialTime);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(project.settings.masterMuted);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const rafRef = useRef<number | null>(null);
  const startWallRef = useRef(0);
  const startPosRef = useRef(0);
  const exportAbortRef = useRef<AbortController | null>(null);

  const playbackProject = useMemo(
    () => ({
      ...project,
      settings: { ...project.settings, masterMuted: muted },
    }),
    [project, muted]
  );

  const projectRef = useRef(playbackProject);
  projectRef.current = playbackProject;
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const loopRef = useRef(loop);
  loopRef.current = loop;
  const playheadRef = useRef(playheadSec);
  playheadRef.current = playheadSec;

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    sharedAudioScheduler.stop();
    setIsPlaying(false);
  }, []);

  const startPlayback = useCallback(
    (fromSec: number, rateOverride?: number) => {
      if (totalDur <= 0) return;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const rate = rateOverride ?? playbackRateRef.current;
      const startAt = fromSec >= totalDur - 0.05 ? 0 : Math.max(0, Math.min(totalDur, fromSec));
      setPlayheadSec(startAt);
      setIsPlaying(true);
      startWallRef.current = performance.now();
      startPosRef.current = startAt;

      sharedAudioScheduler.start(projectRef.current, startAt, undefined, rate).catch(() => {});

      const tick = () => {
        const elapsed = (performance.now() - startWallRef.current) / 1000;
        const nextPos = startPosRef.current + elapsed * playbackRateRef.current;
        if (nextPos >= totalDur) {
          if (loopRef.current) {
            startPlayback(0, playbackRateRef.current);
            return;
          }
          setPlayheadSec(totalDur);
          stopPlayback();
          return;
        }
        setPlayheadSec(nextPos);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [totalDur, stopPlayback]
  );

  const handleTogglePlay = useCallback(() => {
    if (totalDur <= 0) return;
    if (isPlaying) stopPlayback();
    else startPlayback(playheadSec);
  }, [totalDur, isPlaying, playheadSec, startPlayback, stopPlayback]);

  const handleSeek = useCallback(
    (timeSec: number) => {
      if (totalDur <= 0) return;
      const clamped = Math.max(0, Math.min(totalDur, timeSec));
      setPlayheadSec(clamped);
      if (isPlaying) startPlayback(clamped);
    },
    [totalDur, isPlaying, startPlayback]
  );

  const handleChangePlaybackRate = useCallback(
    (rate: number) => {
      setPlaybackRate(rate);
      if (isPlaying) {
        startPlayback(playheadRef.current, rate);
      }
    },
    [isPlaying, startPlayback]
  );

  const handleDownload = useCallback(async () => {
    if (exportAbortRef.current) return;
    stopPlayback();
    setDownloadError(null);
    setDownloadProgress(0);
    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportProjectVideo(
        projectRef.current,
        (ratio) => setDownloadProgress(ratio),
        controller.signal
      );
      if (!result.blob || result.blob.size < 1024) {
        throw new Error('Exported video file was empty.');
      }
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      if (!controller.signal.aborted) {
        const msg = err instanceof Error ? err.message : 'Unable to export video.';
        setDownloadError(msg);
        window.setTimeout(() => setDownloadError(null), 6000);
      }
    } finally {
      exportAbortRef.current = null;
      setDownloadProgress(null);
    }
  }, [stopPlayback]);

  useEffect(() => {
    if (totalDur <= 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [totalDur, handleTogglePlay]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      exportAbortRef.current?.abort();
      sharedAudioScheduler.stop();
    };
  }, []);

  return (
    <VideoGround
      project={playbackProject}
      playheadSec={playheadSec}
      isPlaying={isPlaying}
      muted={muted}
      playbackRate={playbackRate}
      loop={loop}
      downloadProgress={downloadProgress}
      downloadError={downloadError}
      onTogglePlay={handleTogglePlay}
      onSeek={handleSeek}
      onToggleMute={() => setMuted((v) => !v)}
      onChangePlaybackRate={handleChangePlaybackRate}
      onToggleLoop={() => setLoop((v) => !v)}
      onDownload={handleDownload}
    />
  );
}
