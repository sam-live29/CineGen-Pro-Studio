import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDefaultProject } from './data/defaultProject';
import { RESOLUTION_PRESETS, computeTotalDuration } from './utils/timecode';
import { resolveStageAspect } from './utils/stageFit';
import { sharedAudioScheduler } from './utils/audioEngine';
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

  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(project.settings.masterMuted);

  const rafRef = useRef<number | null>(null);
  const startWallRef = useRef(0);
  const startPosRef = useRef(0);
  const totalDur = useMemo(() => computeTotalDuration(project.scenes), [project.scenes]);

  const playbackProject = useMemo(
    () => ({
      ...project,
      settings: { ...project.settings, masterMuted: muted },
    }),
    [project, muted]
  );

  const projectRef = useRef(playbackProject);
  projectRef.current = playbackProject;

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    sharedAudioScheduler.stop();
    setIsPlaying(false);
  }, []);

  const startPlayback = useCallback(
    (fromSec: number) => {
      if (totalDur <= 0) return;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const startAt = fromSec >= totalDur - 0.05 ? 0 : Math.max(0, Math.min(totalDur, fromSec));
      setPlayheadSec(startAt);
      setIsPlaying(true);
      startWallRef.current = performance.now();
      startPosRef.current = startAt;

      sharedAudioScheduler.start(projectRef.current, startAt).catch(() => {});

      const tick = () => {
        const elapsed = (performance.now() - startWallRef.current) / 1000;
        const nextPos = startPosRef.current + elapsed;
        if (nextPos >= totalDur) {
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

  useEffect(() => {
    if (totalDur <= 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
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
      sharedAudioScheduler.stop();
    };
  }, []);

  return (
    <VideoGround
      project={playbackProject}
      playheadSec={playheadSec}
      isPlaying={isPlaying}
      muted={muted}
      onTogglePlay={handleTogglePlay}
      onSeek={handleSeek}
      onToggleMute={() => setMuted((v) => !v)}
    />
  );
}
