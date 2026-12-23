import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal, Layers } from 'lucide-react';
import { createDefaultProject } from './data/defaultProject';
import type {
  AspectRatio,
  ProductionProject,
  Scene,
  SfxCue,
} from './types/studio';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from './utils/history';
import {
  addBlankScene,
  addSfxCue,
  buildScriptPacingEnvelope,
  deleteScene,
  deleteSfxCue,
  duplicateScene,
  reorderScenes,
  resizeSceneDuration,
  splitSceneAtTime,
  touchProject,
  updateSceneById,
  updateSfxCue,
} from './utils/timelineOps';
import {
  RESOLUTION_PRESETS,
  computeSceneRanges,
  computeTotalDuration,
  snapToFrame,
} from './utils/timecode';
import { summarizeValidation, validateProduction } from './utils/validation';
import {
  downloadProjectJson,
  loadMediaBlob,
  loadProjectLocal,
  parseProjectFile,
  saveMediaBlob,
  saveProjectLocal,
} from './utils/storage';
import { decodeAudioUrl, extractWaveformPeaks, sharedAudioScheduler } from './utils/audioEngine';
import { TopBar } from './components/TopBar';
import { PreviewMonitor } from './components/PreviewMonitor';
import { TimelineDock } from './components/TimelineDock';
import { InspectorPanel, InspectorTab } from './components/InspectorPanel';
import { BriefModal, ExportModal, ValidationModal } from './components/Modals';

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export default function App() {
  const [history, setHistory] = useState(() => createHistory<ProductionProject>(createDefaultProject()));
  const project = history.present;

  const [selectedSceneId, setSelectedSceneId] = useState<string>(project.scenes[0]?.id ?? '');
  const [selectedSfxId, setSelectedSfxId] = useState<string | null>(null);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [showGuides, setShowGuides] = useState(false);

  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('scene');
  const [mobilePanel, setMobilePanel] = useState<'timeline' | 'inspector'>('timeline');

  const [isDirty, setIsDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [voBusySceneId, setVoBusySceneId] = useState<string | null>(null);

  const [briefModalOpen, setBriefModalOpen] = useState(false);
  const [validationOpen, setValidationOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const playbackRafRef = useRef<number | null>(null);
  const playbackStartWallRef = useRef(0);
  const playbackStartPosRef = useRef(0);
  const projectRef = useRef(project);
  projectRef.current = project;

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const commit = useCallback((updater: (p: ProductionProject) => ProductionProject) => {
    setHistory((h) => {
      const next = updater(h.present);
      if (next === h.present) return h;
      setIsDirty(true);
      return pushHistory(h, next);
    });
  }, []);

  // Hydrate locally saved workspace & IndexedDB media blobs on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await loadProjectLocal();
      if (!saved || cancelled) return;

      // Rehydrate any persisted media/audio blobs back to object URLs
      const restoredScenes = await Promise.all(
        saved.scenes.map(async (scene) => {
          let mediaUrl = scene.mediaUrl;
          let voUrl = scene.voiceover.audioUrl;
          if (scene.mediaBlobId) {
            const blob = await loadMediaBlob(scene.mediaBlobId);
            if (blob) mediaUrl = URL.createObjectURL(blob);
          }
          if (scene.voiceover.audioBlobId) {
            const blob = await loadMediaBlob(scene.voiceover.audioBlobId);
            if (blob) voUrl = URL.createObjectURL(blob);
          }
          return {
            ...scene,
            mediaUrl,
            voiceover: { ...scene.voiceover, audioUrl: voUrl },
          };
        })
      );

      let musicUrl = saved.musicTrack.audioUrl;
      if (saved.musicTrack.audioBlobId) {
        const blob = await loadMediaBlob(saved.musicTrack.audioBlobId);
        if (blob) musicUrl = URL.createObjectURL(blob);
      }

      if (cancelled) return;
      const hydrated: ProductionProject = {
        ...saved,
        scenes: restoredScenes,
        musicTrack: { ...saved.musicTrack, audioUrl: musicUrl },
      };
      setHistory(createHistory(hydrated));
      setSelectedSceneId(hydrated.scenes[0]?.id ?? '');
      setLastSavedAt(saved.updatedAt);
      setIsDirty(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const totalDur = useMemo(() => computeTotalDuration(project.scenes), [project.scenes]);
  const validationIssues = useMemo(() => validateProduction(project), [project]);
  const validationSummary = useMemo(() => summarizeValidation(validationIssues), [validationIssues]);
  const selectedScene = useMemo(
    () => project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0] ?? null,
    [project.scenes, selectedSceneId]
  );

  // Stop playback helper
  const stopPlayback = useCallback(() => {
    if (playbackRafRef.current !== null) {
      cancelAnimationFrame(playbackRafRef.current);
      playbackRafRef.current = null;
    }
    sharedAudioScheduler.stop();
    setIsPlaying(false);
  }, []);

  const startPlayback = useCallback(
    async (fromSec: number) => {
      const dur = computeTotalDuration(projectRef.current.scenes);
      const startAt = fromSec >= dur - 0.05 ? 0 : fromSec;
      setPlayheadSec(startAt);
      setIsPlaying(true);
      playbackStartWallRef.current = performance.now();
      playbackStartPosRef.current = startAt;

      sharedAudioScheduler.start(projectRef.current, startAt).catch(() => {
        // Continue silent visual preview if browser blocks AudioContext
      });

      const tick = () => {
        const elapsed = (performance.now() - playbackStartWallRef.current) / 1000;
        const nextPos = playbackStartPosRef.current + elapsed;
        const curDur = computeTotalDuration(projectRef.current.scenes);

        if (nextPos >= curDur) {
          if (loopEnabled) {
            playbackStartWallRef.current = performance.now();
            playbackStartPosRef.current = 0;
            setPlayheadSec(0);
            sharedAudioScheduler.start(projectRef.current, 0).catch(() => {});
          } else {
            setPlayheadSec(curDur);
            stopPlayback();
            return;
          }
        } else {
          setPlayheadSec(nextPos);
        }
        playbackRafRef.current = requestAnimationFrame(tick);
      };
      playbackRafRef.current = requestAnimationFrame(tick);
    },
    [loopEnabled, stopPlayback]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) stopPlayback();
    else startPlayback(playheadSec);
  }, [isPlaying, playheadSec, startPlayback, stopPlayback]);

  const handleSeek = useCallback(
    (timeSec: number) => {
      const clamped = Math.max(0, Math.min(totalDur, timeSec));
      setPlayheadSec(clamped);
      if (isPlaying) {
        startPlayback(clamped);
      }
    },
    [totalDur, isPlaying, startPlayback]
  );

  const handleStepFrame = useCallback(
    (deltaFrames: number) => {
      if (isPlaying) stopPlayback();
      const step = deltaFrames / Math.max(1, project.settings.frameRate);
      setPlayheadSec((prev) => snapToFrame(Math.max(0, Math.min(totalDur, prev + step)), project.settings.frameRate));
    },
    [isPlaying, project.settings.frameRate, stopPlayback, totalDur]
  );

  const handleJumpScene = useCallback(
    (delta: number) => {
      const ranges = computeSceneRanges(project.scenes);
      const curIdx = Math.max(
        0,
        ranges.findIndex((r) => playheadSec >= r.startSec && playheadSec < r.endSec)
      );
      const nextIdx = Math.max(0, Math.min(ranges.length - 1, curIdx + delta));
      const target = ranges[nextIdx];
      if (target) {
        setSelectedSceneId(target.scene.id);
        handleSeek(target.startSec);
      }
    },
    [handleSeek, playheadSec, project.scenes]
  );

  const handleSaveLocal = useCallback(async () => {
    try {
      const ts = await saveProjectLocal(projectRef.current);
      setLastSavedAt(ts);
      setIsDirty(false);
      showNotice('Project saved to browser workspace');
    } catch {
      showNotice('Unable to save to browser storage');
    }
  }, [showNotice]);

  // Global keyboard shortcuts (skip when typing inside form fields)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveLocal();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) setHistory((h) => redoHistory(h));
        else setHistory((h) => undoHistory(h));
        return;
      }
      if (inInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepFrame(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepFrame(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveLocal, handleStepFrame, handleTogglePlay]);

  const handleAssetError = useCallback((sceneId: string, broken: boolean) => {
    setHistory((h) => {
      const target = h.present.scenes.find((s) => s.id === sceneId);
      if (!target || Boolean(target.assetBroken) === broken) return h;
      return {
        ...h,
        present: updateSceneById(h.present, sceneId, { assetBroken: broken }),
      };
    });
  }, []);

  const handleSelectScene = useCallback(
    (sceneId: string, jumpToStart = false) => {
      setSelectedSceneId(sceneId);
      setSelectedSfxId(null);
      if (jumpToStart) {
        const ranges = computeSceneRanges(project.scenes);
        const match = ranges.find((r) => r.scene.id === sceneId);
        if (match) handleSeek(match.startSec);
      }
    },
    [handleSeek, project.scenes]
  );

  // Media Uploads persisted in IndexedDB
  const handleUploadSceneMedia = useCallback(
    async (sceneId: string, file: File) => {
      const blobId = `media-${sceneId}-${Date.now()}`;
      await saveMediaBlob(blobId, file);
      const url = URL.createObjectURL(file);
      const mediaType = file.type.startsWith('video/') ? 'video' : 'image';
      commit((p) =>
        updateSceneById(p, sceneId, (s) => ({
          ...s,
          mediaType,
          mediaUrl: url,
          mediaBlobId: blobId,
          mediaName: file.name,
          assetBroken: false,
        }))
      );
      showNotice(`Loaded ${file.name}`);
    },
    [commit, showNotice]
  );

  const handleUploadSceneVo = useCallback(
    async (sceneId: string, file: File) => {
      const blobId = `vo-${sceneId}-${Date.now()}`;
      await saveMediaBlob(blobId, file);
      const url = URL.createObjectURL(file);
      let duration: number | undefined;
      let waveform: number[] | undefined;
      try {
        const ctx = sharedAudioScheduler.ensureContext();
        const buf = await decodeAudioUrl(ctx, url);
        duration = Number(buf.duration.toFixed(2));
        waveform = extractWaveformPeaks(buf, 48);
      } catch {
        // Proceed with audio URL even if peak decode fails
      }
      commit((p) =>
        updateSceneById(p, sceneId, (s) => ({
          ...s,
          voiceover: {
            ...s.voiceover,
            audioUrl: url,
            audioBlobId: blobId,
            actualDurationSec: duration,
            waveform,
            source: 'uploaded',
          },
        }))
      );
      showNotice(`Attached VO: ${file.name}`);
    },
    [commit, showNotice]
  );

  const handleUploadMusicFile = useCallback(
    async (file: File) => {
      const blobId = `music-${Date.now()}`;
      await saveMediaBlob(blobId, file);
      const url = URL.createObjectURL(file);
      let duration: number | undefined;
      try {
        const ctx = sharedAudioScheduler.ensureContext();
        const buf = await decodeAudioUrl(ctx, url);
        duration = Number(buf.duration.toFixed(2));
      } catch {
        // Ignore decode duration error
      }
      commit((p) =>
        touchProject({
          ...p,
          musicTrack: {
            ...p.musicTrack,
            preset: 'custom',
            title: file.name,
            audioUrl: url,
            audioBlobId: blobId,
            actualDurationSec: duration,
          },
        })
      );
      showNotice(`Loaded music bed: ${file.name}`);
    },
    [commit, showNotice]
  );

  const handleUploadBrandLogo = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          commit((p) => touchProject({ ...p, brand: { ...p.brand, logoDataUrl: reader.result as string } }));
          showNotice('Brand logo updated');
        }
      };
      reader.readAsDataURL(file);
    },
    [commit, showNotice]
  );

  // Server-side Gemini TTS voiceover synthesis (gemini-3.8-flash-lite-tts)
  const handleSynthesizeSceneVo = useCallback(
    async (sceneId: string) => {
      const scene = projectRef.current.scenes.find((s) => s.id === sceneId);
      if (!scene || !scene.voiceover.script.trim()) return;
      setVoBusySceneId(sceneId);
      try {
        const res = await fetch('/api/generate-voiceover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            script: scene.voiceover.script,
            voice: projectRef.current.voTrack.voice,
            style: scene.voiceover.delivery || projectRef.current.voTrack.style,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Voiceover synthesis failed.');
        }

        const blob = base64ToBlob(data.base64Audio, data.mimeType || 'audio/wav');
        const blobId = `vo-tts-${sceneId}-${Date.now()}`;
        await saveMediaBlob(blobId, blob);
        const url = URL.createObjectURL(blob);

        let actualDurationSec: number | undefined;
        let waveform: number[] | undefined;
        try {
          const ctx = sharedAudioScheduler.ensureContext();
          const buf = await decodeAudioUrl(ctx, url);
          actualDurationSec = Number(buf.duration.toFixed(2));
          waveform = extractWaveformPeaks(buf, 48);
        } catch {
          // Keep audio playback even if waveform fails
        }

        commit((p) =>
          updateSceneById(p, sceneId, (s) => ({
            ...s,
            voiceover: {
              ...s.voiceover,
              audioUrl: url,
              audioBlobId: blobId,
              actualDurationSec,
              waveform,
              source: 'tts',
            },
          }))
        );
        showNotice(`Synthesized VO (${actualDurationSec ? `${actualDurationSec.toFixed(1)}s` : 'WAV'})`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Voiceover synthesis failed');
      } finally {
        setVoBusySceneId(null);
      }
    },
    [commit, showNotice]
  );

  // Surgical single-scene revision via Gemini Helium
  const handleReviseScene = useCallback(
    async (sceneId: string, instruction: string): Promise<string> => {
      const target = projectRef.current.scenes.find((s) => s.id === sceneId);
      if (!target) throw new Error('Scene not found.');
      const res = await fetch('/api/revise-scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction,
          scene: target,
          projectContext: {
            brand: projectRef.current.brand.name,
            aspectRatio: projectRef.current.settings.aspectRatio,
            visualStyle: projectRef.current.brief.visualStyle,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Revision failed.');

      const patch = data.patch || {};
      commit((p) =>
        updateSceneById(p, sceneId, (s) => {
          const nextScript = typeof patch.voScript === 'string' ? patch.voScript : s.voiceover.script;
          const scriptChanged = nextScript !== s.voiceover.script;
          return {
            ...s,
            title: typeof patch.title === 'string' ? patch.title : s.title,
            durationSec: typeof patch.durationSec === 'number' ? Math.max(1, Math.min(60, patch.durationSec)) : s.durationSec,
            cameraMove: patch.cameraMove ?? s.cameraMove,
            moveIntensity: typeof patch.moveIntensity === 'number' ? patch.moveIntensity : s.moveIntensity,
            framing: typeof patch.framing === 'string' ? patch.framing : s.framing,
            lighting: typeof patch.lighting === 'string' ? patch.lighting : s.lighting,
            composition: typeof patch.composition === 'string' ? patch.composition : s.composition,
            visualNotes: typeof patch.visualNotes === 'string' ? patch.visualNotes : s.visualNotes,
            colorGrade: patch.colorGrade ?? s.colorGrade,
            transitionIn: patch.transitionIn ?? s.transitionIn,
            transitionDurationSec:
              typeof patch.transitionDurationSec === 'number'
                ? patch.transitionDurationSec
                : s.transitionDurationSec,
            overlay: {
              ...s.overlay,
              headline: typeof patch.overlayHeadline === 'string' ? patch.overlayHeadline : s.overlay.headline,
              subline: typeof patch.overlaySubline === 'string' ? patch.overlaySubline : s.overlay.subline,
              position: patch.overlayPosition ?? s.overlay.position,
            },
            voiceover: {
              ...s.voiceover,
              script: nextScript,
              delivery: typeof patch.voDelivery === 'string' ? patch.voDelivery : s.voiceover.delivery,
              startOffsetSec:
                typeof patch.voStartOffsetSec === 'number'
                  ? patch.voStartOffsetSec
                  : s.voiceover.startOffsetSec,
              ...(scriptChanged
                ? {
                    audioUrl: undefined,
                    audioBlobId: undefined,
                    actualDurationSec: undefined,
                    source: 'script-only' as const,
                    waveform: buildScriptPacingEnvelope(nextScript, 40),
                  }
                : {}),
            },
          };
        })
      );
      return data.summary || 'Revision applied to selected scene.';
    },
    [commit]
  );

  // Full 7-point directed production brief planner
  const handlePlanProduction = useCallback(
    async (params: {
      prompt: string;
      durationSec: number;
      aspectRatio: AspectRatio;
      brandName: string;
    }) => {
      const res = await fetch('/api/plan-production', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not plan production.');

      const plan = data.plan;
      const existingAssets = projectRef.current.scenes.map((s) => s.mediaUrl).filter(Boolean);
      const now = Date.now();
      let cursor = 0;
      const newSfx: SfxCue[] = [];

      const newScenes: Scene[] = (plan.scenes || []).map((ps: Record<string, unknown>, idx: number) => {
        const dur = Math.max(1, Number(ps.durationSec) || 5);
        const sceneId = `scene-${now}-${idx}`;
        const voScript = String(ps.voScript || '');
        if (ps.sfxLabel) {
          newSfx.push({
            id: `sfx-${now}-${idx}`,
            label: String(ps.sfxLabel),
            kind: (ps.sfxKind as SfxCue['kind']) || 'whoosh',
            timeSec: Number(cursor.toFixed(2)),
            durationSec: 0.9,
            gainDb: -7,
            sceneId,
          });
        }
        cursor += dur;
        return {
          id: sceneId,
          title: String(ps.title || `Scene ${idx + 1}`),
          durationSec: dur,
          mediaType: 'image',
          mediaUrl: existingAssets[idx % Math.max(1, existingAssets.length)] || '',
          cameraMove: (ps.cameraMove as Scene['cameraMove']) || 'static',
          moveIntensity: Number(ps.moveIntensity ?? 0.25),
          framing: String(ps.framing || ''),
          lighting: String(ps.lighting || ''),
          composition: String(ps.composition || ''),
          visualNotes: String(ps.visualNotes || ''),
          colorGrade: (ps.colorGrade as Scene['colorGrade']) || 'neutral-film',
          transitionIn: (ps.transitionIn as Scene['transitionIn']) || 'cut',
          transitionDurationSec: Number(ps.transitionDurationSec ?? 0),
          overlay: {
            headline: String(ps.overlayHeadline || ''),
            subline: String(ps.overlaySubline || ''),
            position: (ps.overlayPosition as Scene['overlay']['position']) || 'bottom-left',
            scale: 1,
            showBrandMark: Boolean(ps.showBrandMark),
          },
          voiceover: {
            script: voScript,
            delivery: String(ps.voDelivery || 'Calm, measured'),
            startOffsetSec: 0.4,
            waveform: buildScriptPacingEnvelope(voScript, 40),
            source: 'script-only',
          },
        };
      });

      const defaultRes = RESOLUTION_PRESETS[params.aspectRatio][0].label;
      commit((p) =>
        touchProject({
          ...p,
          name: String(plan.projectName || p.name),
          settings: {
            ...p.settings,
            aspectRatio: params.aspectRatio,
            resolution: defaultRes,
            targetDurationSec: Number(params.durationSec),
          },
          brand: {
            ...p.brand,
            name: String(plan.brandName || params.brandName || p.brand.name),
            productLine: String(plan.productLine || p.brand.productLine),
            accentHex: typeof plan.accentHex === 'string' && /^#/.test(plan.accentHex) ? plan.accentHex : p.brand.accentHex,
            palette: Array.isArray(plan.palette) && plan.palette.length >= 3 ? plan.palette : p.brand.palette,
          },
          brief: {
            ...p.brief,
            ...(plan.brief || {}),
          },
          musicTrack: {
            ...p.musicTrack,
            preset: plan.musicPreset || p.musicTrack.preset,
            bpm: Number(plan.musicBpm) || p.musicTrack.bpm,
          },
          voTrack: {
            ...p.voTrack,
            style: String(plan.voStyle || p.voTrack.style),
          },
          scenes: newScenes,
          sfxCues: newSfx,
        })
      );

      if (newScenes[0]) {
        setSelectedSceneId(newScenes[0].id);
        setPlayheadSec(0);
      }
      showNotice('Directed production plan applied');
    },
    [commit, showNotice]
  );

  const handleOpenProjectFile = useCallback(
    async (file: File) => {
      try {
        const parsed = await parseProjectFile(file);
        stopPlayback();
        setHistory(createHistory(parsed));
        setSelectedSceneId(parsed.scenes[0]?.id ?? '');
        setPlayheadSec(0);
        setIsDirty(true);
        showNotice(`Opened ${file.name}`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Invalid project file');
      }
    },
    [showNotice, stopPlayback]
  );

  const ranges = useMemo(() => computeSceneRanges(project.scenes), [project.scenes]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0e0f11] text-[#eceef2]">
      {/* Top NLE Bar */}
      <TopBar
        project={project}
        canUndo={canUndo(history)}
        canRedo={canRedo(history)}
        isDirty={isDirty}
        lastSavedAt={lastSavedAt}
        errorCount={validationSummary.errors}
        warningCount={validationSummary.warnings}
        onRenameProject={(name) => commit((p) => touchProject({ ...p, name }))}
        onUndo={() => setHistory((h) => undoHistory(h))}
        onRedo={() => setHistory((h) => redoHistory(h))}
        onSaveLocal={handleSaveLocal}
        onDownloadJson={() => {
          downloadProjectJson(project);
          showNotice('Downloaded project JSON');
        }}
        onOpenProjectFile={handleOpenProjectFile}
        onOpenBriefModal={() => setBriefModalOpen(true)}
        onOpenValidation={() => setValidationOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        inspectorOpen={inspectorOpen}
      />

      {/* DESKTOP LAYOUT (lg+) */}
      <div className="hidden lg:flex flex-1 flex-col min-h-0 overflow-hidden">
        {/* Upper Workspace: Preview Monitor + Inspector */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <PreviewMonitor
            project={project}
            playheadSec={playheadSec}
            isPlaying={isPlaying}
            loopEnabled={loopEnabled}
            showGuides={showGuides}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onStepFrame={handleStepFrame}
            onJumpScene={handleJumpScene}
            onToggleLoop={() => setLoopEnabled((v) => !v)}
            onToggleGuides={() => setShowGuides((v) => !v)}
            onToggleMasterMute={() =>
              commit((p) =>
                touchProject({
                  ...p,
                  settings: { ...p.settings, masterMuted: !p.settings.masterMuted },
                })
              )
            }
            onChangeMasterGain={(db) =>
              commit((p) =>
                touchProject({ ...p, settings: { ...p.settings, masterGainDb: db } })
              )
            }
            onAssetError={handleAssetError}
          />
          {inspectorOpen && (
            <div className="w-[320px] xl:w-[344px] shrink-0 min-h-0">
              <InspectorPanel
                project={project}
                selectedScene={selectedScene}
                selectedSfxId={selectedSfxId}
                activeTab={inspectorTab}
                onChangeTab={setInspectorTab}
                onUpdateScene={(id, fn) => commit((p) => updateSceneById(p, id, fn))}
                onUploadSceneMedia={handleUploadSceneMedia}
                onUploadSceneVo={handleUploadSceneVo}
                onSynthesizeSceneVo={handleSynthesizeSceneVo}
                onReviseScene={handleReviseScene}
                onUpdateVoTrack={(patch) =>
                  commit((p) => touchProject({ ...p, voTrack: { ...p.voTrack, ...patch } }))
                }
                onUpdateMusicTrack={(patch) =>
                  commit((p) => touchProject({ ...p, musicTrack: { ...p.musicTrack, ...patch } }))
                }
                onUploadMusicFile={handleUploadMusicFile}
                onUpdateSfxTrack={(patch) =>
                  commit((p) => touchProject({ ...p, sfxTrack: { ...p.sfxTrack, ...patch } }))
                }
                onAddSfxCue={() =>
                  commit((p) =>
                    addSfxCue(p, {
                      label: 'Foley Cue',
                      kind: 'soft-tick',
                      timeSec: playheadSec,
                      durationSec: 0.6,
                      gainDb: -8,
                      sceneId: selectedScene?.id,
                    })
                  )
                }
                onUpdateSfxCue={(cueId, patch) => commit((p) => updateSfxCue(p, cueId, patch))}
                onDeleteSfxCue={(cueId) => {
                  commit((p) => deleteSfxCue(p, cueId));
                  if (selectedSfxId === cueId) setSelectedSfxId(null);
                }}
                onAuditionSfx={(cue) =>
                  sharedAudioScheduler.auditionSfx(
                    cue,
                    project.settings.masterGainDb,
                    project.sfxTrack.gainDb
                  )
                }
                onUpdateSettings={(patch) =>
                  commit((p) => touchProject({ ...p, settings: { ...p.settings, ...patch } }))
                }
                onUpdateBrand={(patch) =>
                  commit((p) => touchProject({ ...p, brand: { ...p.brand, ...patch } }))
                }
                onUpdateBrief={(patch) =>
                  commit((p) => touchProject({ ...p, brief: { ...p.brief, ...patch } }))
                }
                onUploadBrandLogo={handleUploadBrandLogo}
                onOpenBriefModal={() => setBriefModalOpen(true)}
                voBusySceneId={voBusySceneId}
              />
            </div>
          )}
        </div>

        {/* Lower Dock: Scene Strip & Separate Audio Tracks */}
        <div className="h-[268px] shrink-0 min-h-0">
          <TimelineDock
            project={project}
            selectedSceneId={selectedScene?.id ?? ''}
            selectedSfxId={selectedSfxId}
            playheadSec={playheadSec}
            onSelectScene={handleSelectScene}
            onSelectSfx={(cue) => {
              setSelectedSfxId(cue?.id ?? null);
              if (cue) setInspectorTab('audio');
            }}
            onSeek={handleSeek}
            onAddScene={() => {
              const out = addBlankScene(project, selectedScene?.id);
              commit(() => out.project);
              setSelectedSceneId(out.newSceneId);
            }}
            onDuplicateScene={() => {
              if (!selectedScene) return;
              const out = duplicateScene(project, selectedScene.id);
              commit(() => out.project);
              if (out.newSceneId) setSelectedSceneId(out.newSceneId);
            }}
            onSplitAtPlayhead={() => {
              const out = splitSceneAtTime(project, playheadSec);
              if (out.newSceneId) {
                commit(() => out.project);
                setSelectedSceneId(out.newSceneId);
                showNotice('Split scene at playhead');
              } else {
                showNotice('Move playhead inside a scene to split');
              }
            }}
            onDeleteScene={() => {
              if (!selectedScene) return;
              const idx = project.scenes.findIndex((s) => s.id === selectedScene.id);
              commit((p) => deleteScene(p, selectedScene.id));
              const fallback = project.scenes[Math.max(0, idx - 1)] || project.scenes[0];
              if (fallback) setSelectedSceneId(fallback.id);
            }}
            onMoveScene={(dir) => {
              const idx = project.scenes.findIndex((s) => s.id === selectedScene?.id);
              if (idx < 0) return;
              commit((p) => reorderScenes(p, idx, idx + dir));
            }}
            onResizeScene={(sceneId, durationSec) =>
              commit((p) => resizeSceneDuration(p, sceneId, durationSec))
            }
            onToggleTrackFlag={(track, flag) =>
              commit((p) => {
                if (track === 'vo') {
                  return touchProject({ ...p, voTrack: { ...p.voTrack, [flag]: !p.voTrack[flag] } });
                }
                if (track === 'music') {
                  return touchProject({ ...p, musicTrack: { ...p.musicTrack, [flag]: !p.musicTrack[flag] } });
                }
                return touchProject({ ...p, sfxTrack: { ...p.sfxTrack, [flag]: !p.sfxTrack[flag] } });
              })
            }
          />
        </div>
      </div>

      {/* MOBILE / TABLET LAYOUT (<lg) */}
      <div className="flex lg:hidden flex-1 flex-col min-h-0 overflow-hidden">
        {/* Compact priority preview */}
        <div className="h-[38vh] min-h-[230px] max-h-[340px] shrink-0 flex flex-col border-b border-[#272b32]">
          <PreviewMonitor
            project={project}
            playheadSec={playheadSec}
            isPlaying={isPlaying}
            loopEnabled={loopEnabled}
            showGuides={showGuides}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onStepFrame={handleStepFrame}
            onJumpScene={handleJumpScene}
            onToggleLoop={() => setLoopEnabled((v) => !v)}
            onToggleGuides={() => setShowGuides((v) => !v)}
            onToggleMasterMute={() =>
              commit((p) =>
                touchProject({
                  ...p,
                  settings: { ...p.settings, masterMuted: !p.settings.masterMuted },
                })
              )
            }
            onChangeMasterGain={(db) =>
              commit((p) =>
                touchProject({ ...p, settings: { ...p.settings, masterGainDb: db } })
              )
            }
            onAssetError={handleAssetError}
          />
        </div>

        {/* Horizontal swipeable scene selector strip */}
        <div className="shrink-0 flex items-center gap-2 overflow-x-auto px-3 py-2 bg-[#121417] border-b border-[#272b32]">
          {ranges.map((r) => {
            const active = r.scene.id === selectedScene?.id;
            return (
              <button
                key={`mob-${r.scene.id}`}
                type="button"
                onClick={() => handleSelectScene(r.scene.id, true)}
                className={`shrink-0 w-[108px] h-[58px] rounded-sm overflow-hidden relative border text-left ${
                  active ? 'border-[#d97724]' : 'border-[#2d323b]'
                }`}
              >
                {r.scene.mediaUrl && r.scene.mediaType === 'image' && (
                  <img
                    src={r.scene.mediaUrl}
                    alt={r.scene.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-60"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/45" />
                <div className="relative z-10 h-full flex flex-col justify-between p-1.5">
                  <div className="flex justify-between font-mono text-[9px] tabular-nums text-[#eceef2]">
                    <span>{String(r.index + 1).padStart(2, '0')}</span>
                    <span>{r.scene.durationSec.toFixed(1)}s</span>
                  </div>
                  <div className="text-[10px] font-medium text-[#eceef2] truncate">
                    {r.scene.title}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Expandable bottom section switcher */}
        <div className="h-9 shrink-0 flex items-center bg-[#15171a] border-b border-[#272b32] px-2 gap-1">
          <button
            type="button"
            onClick={() => setMobilePanel('timeline')}
            className={`flex-1 h-7 flex items-center justify-center gap-1.5 rounded-sm text-[11px] font-medium ${
              mobilePanel === 'timeline'
                ? 'bg-[#23272e] text-[#eceef2]'
                : 'text-[#8b939e]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Tracks</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePanel('inspector')}
            className={`flex-1 h-7 flex items-center justify-center gap-1.5 rounded-sm text-[11px] font-medium ${
              mobilePanel === 'inspector'
                ? 'bg-[#23272e] text-[#eceef2]'
                : 'text-[#8b939e]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
        </div>

        {/* Active Mobile Drawer Content */}
        <div className="flex-1 min-h-0 overflow-hidden">
          {mobilePanel === 'timeline' ? (
            <TimelineDock
              project={project}
              selectedSceneId={selectedScene?.id ?? ''}
              selectedSfxId={selectedSfxId}
              playheadSec={playheadSec}
              onSelectScene={handleSelectScene}
              onSelectSfx={(cue) => {
                setSelectedSfxId(cue?.id ?? null);
                if (cue) {
                  setInspectorTab('audio');
                  setMobilePanel('inspector');
                }
              }}
              onSeek={handleSeek}
              onAddScene={() => {
                const out = addBlankScene(project, selectedScene?.id);
                commit(() => out.project);
                setSelectedSceneId(out.newSceneId);
              }}
              onDuplicateScene={() => {
                if (!selectedScene) return;
                const out = duplicateScene(project, selectedScene.id);
                commit(() => out.project);
                if (out.newSceneId) setSelectedSceneId(out.newSceneId);
              }}
              onSplitAtPlayhead={() => {
                const out = splitSceneAtTime(project, playheadSec);
                if (out.newSceneId) {
                  commit(() => out.project);
                  setSelectedSceneId(out.newSceneId);
                }
              }}
              onDeleteScene={() => {
                if (!selectedScene) return;
                const idx = project.scenes.findIndex((s) => s.id === selectedScene.id);
                commit((p) => deleteScene(p, selectedScene.id));
                const fallback = project.scenes[Math.max(0, idx - 1)] || project.scenes[0];
                if (fallback) setSelectedSceneId(fallback.id);
              }}
              onMoveScene={(dir) => {
                const idx = project.scenes.findIndex((s) => s.id === selectedScene?.id);
                if (idx < 0) return;
                commit((p) => reorderScenes(p, idx, idx + dir));
              }}
              onResizeScene={(sceneId, durationSec) =>
                commit((p) => resizeSceneDuration(p, sceneId, durationSec))
              }
              onToggleTrackFlag={(track, flag) =>
                commit((p) => {
                  if (track === 'vo') {
                    return touchProject({ ...p, voTrack: { ...p.voTrack, [flag]: !p.voTrack[flag] } });
                  }
                  if (track === 'music') {
                    return touchProject({ ...p, musicTrack: { ...p.musicTrack, [flag]: !p.musicTrack[flag] } });
                  }
                  return touchProject({ ...p, sfxTrack: { ...p.sfxTrack, [flag]: !p.sfxTrack[flag] } });
                })
              }
            />
          ) : (
            <InspectorPanel
              project={project}
              selectedScene={selectedScene}
              selectedSfxId={selectedSfxId}
              activeTab={inspectorTab}
              onChangeTab={setInspectorTab}
              onUpdateScene={(id, fn) => commit((p) => updateSceneById(p, id, fn))}
              onUploadSceneMedia={handleUploadSceneMedia}
              onUploadSceneVo={handleUploadSceneVo}
              onSynthesizeSceneVo={handleSynthesizeSceneVo}
              onReviseScene={handleReviseScene}
              onUpdateVoTrack={(patch) =>
                commit((p) => touchProject({ ...p, voTrack: { ...p.voTrack, ...patch } }))
              }
              onUpdateMusicTrack={(patch) =>
                commit((p) => touchProject({ ...p, musicTrack: { ...p.musicTrack, ...patch } }))
              }
              onUploadMusicFile={handleUploadMusicFile}
              onUpdateSfxTrack={(patch) =>
                commit((p) => touchProject({ ...p, sfxTrack: { ...p.sfxTrack, ...patch } }))
              }
              onAddSfxCue={() =>
                commit((p) =>
                  addSfxCue(p, {
                    label: 'Foley Cue',
                    kind: 'soft-tick',
                    timeSec: playheadSec,
                    durationSec: 0.6,
                    gainDb: -8,
                    sceneId: selectedScene?.id,
                  })
                )
              }
              onUpdateSfxCue={(cueId, patch) => commit((p) => updateSfxCue(p, cueId, patch))}
              onDeleteSfxCue={(cueId) => {
                commit((p) => deleteSfxCue(p, cueId));
                if (selectedSfxId === cueId) setSelectedSfxId(null);
              }}
              onAuditionSfx={(cue) =>
                sharedAudioScheduler.auditionSfx(
                  cue,
                  project.settings.masterGainDb,
                  project.sfxTrack.gainDb
                )
              }
              onUpdateSettings={(patch) =>
                commit((p) => touchProject({ ...p, settings: { ...p.settings, ...patch } }))
              }
              onUpdateBrand={(patch) =>
                commit((p) => touchProject({ ...p, brand: { ...p.brand, ...patch } }))
              }
              onUpdateBrief={(patch) =>
                commit((p) => touchProject({ ...p, brief: { ...p.brief, ...patch } }))
              }
              onUploadBrandLogo={handleUploadBrandLogo}
              onOpenBriefModal={() => setBriefModalOpen(true)}
              voBusySceneId={voBusySceneId}
            />
          )}
        </div>
      </div>

      {/* Transient feedback notice (real operation result only) */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-[#1c1f24] border border-[#363c46] text-[#eceef2] text-[11px] px-3 py-1.5 rounded-sm shadow-xl"
        >
          {toast}
        </div>
      )}

      {/* Dialogs */}
      <BriefModal
        open={briefModalOpen}
        onClose={() => setBriefModalOpen(false)}
        onPlanProduction={handlePlanProduction}
      />
      <ValidationModal
        open={validationOpen}
        issues={validationIssues}
        onClose={() => setValidationOpen(false)}
        onJumpToScene={(sceneId) => {
          handleSelectScene(sceneId, true);
          setInspectorTab('scene');
          setInspectorOpen(true);
          setMobilePanel('inspector');
        }}
      />
      <ExportModal
        open={exportOpen}
        project={project}
        issues={validationIssues}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
