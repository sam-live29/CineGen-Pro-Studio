import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDefaultProject } from './data/defaultProject';
import type { AspectRatio, ProductionProject, Scene, SfxCue } from './types/studio';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from './utils/history';
import {
  addSfxCue,
  buildScriptPacingEnvelope,
  deleteSfxCue,
  touchProject,
  updateSceneById,
  updateSfxCue,
} from './utils/timelineOps';
import {
  RESOLUTION_PRESETS,
  computeSceneRanges,
  computeTotalDuration,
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
import { MediaOverviewStrip } from './components/MediaOverviewStrip';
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
  const [showGuides, setShowGuides] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('generate');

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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await loadProjectLocal();
      if (!saved || cancelled) return;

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
  const ranges = useMemo(() => computeSceneRanges(project.scenes), [project.scenes]);
  const selectedScene = useMemo(
    () => project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0] ?? null,
    [project.scenes, selectedSceneId]
  );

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
      if (playbackRafRef.current !== null) {
        cancelAnimationFrame(playbackRafRef.current);
        playbackRafRef.current = null;
      }
      const dur = computeTotalDuration(projectRef.current.scenes);
      const startAt = fromSec >= dur - 0.05 ? 0 : Math.max(0, Math.min(dur, fromSec));
      setPlayheadSec(startAt);
      setIsPlaying(true);
      playbackStartWallRef.current = performance.now();
      playbackStartPosRef.current = startAt;

      sharedAudioScheduler.start(projectRef.current, startAt).catch(() => {});

      const tick = () => {
        const elapsed = (performance.now() - playbackStartWallRef.current) / 1000;
        const nextPos = playbackStartPosRef.current + elapsed;
        const curDur = computeTotalDuration(projectRef.current.scenes);

        if (nextPos >= curDur) {
          setPlayheadSec(curDur);
          stopPlayback();
          return;
        }
        setPlayheadSec(Math.max(0, Math.min(curDur, nextPos)));
        playbackRafRef.current = requestAnimationFrame(tick);
      };
      playbackRafRef.current = requestAnimationFrame(tick);
    },
    [stopPlayback]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) stopPlayback();
    else startPlayback(playheadSec);
  }, [isPlaying, playheadSec, startPlayback, stopPlayback]);

  const handleSeek = useCallback(
    (timeSec: number) => {
      const clamped = Math.max(0, Math.min(totalDur, timeSec));
      setPlayheadSec(clamped);
      if (isPlaying) startPlayback(clamped);
    },
    [totalDur, isPlaying, startPlayback]
  );

  const handleSaveLocal = useCallback(async () => {
    try {
      const ts = await saveProjectLocal(projectRef.current);
      setLastSavedAt(ts);
      setIsDirty(false);
      showNotice('Project saved to workspace');
    } catch {
      showNotice('Unable to save to browser storage');
    }
  }, [showNotice]);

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
      if (!inInput && e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveLocal, handleTogglePlay]);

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
        const match = ranges.find((r) => r.scene.id === sceneId);
        if (match) handleSeek(match.startSec);
      }
    },
    [handleSeek, ranges]
  );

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
        // Proceed even if waveform extraction fails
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
      showNotice(`Attached audio: ${file.name}`);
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
        // Proceed even if duration decode fails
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
      showNotice(`Loaded music: ${file.name}`);
    },
    [commit, showNotice]
  );

  const handleUploadBrandLogo = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          commit((p) =>
            touchProject({ ...p, brand: { ...p.brand, logoDataUrl: reader.result as string } })
          );
          showNotice('End-frame logo updated');
        }
      };
      reader.readAsDataURL(file);
    },
    [commit, showNotice]
  );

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
        if (!res.ok) throw new Error(data.error || 'Voiceover generation failed.');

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
        showNotice(`Generated voiceover${actualDurationSec ? ` (${actualDurationSec.toFixed(1)}s)` : ''}`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Voiceover generation failed');
      } finally {
        setVoBusySceneId(null);
      }
    },
    [commit, showNotice]
  );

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
            durationSec:
              typeof patch.durationSec === 'number'
                ? Math.max(1, Math.min(60, patch.durationSec))
                : s.durationSec,
            cameraMove: patch.cameraMove ?? s.cameraMove,
            moveIntensity:
              typeof patch.moveIntensity === 'number' ? patch.moveIntensity : s.moveIntensity,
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
              headline:
                typeof patch.overlayHeadline === 'string'
                  ? patch.overlayHeadline
                  : s.overlay.headline,
              subline:
                typeof patch.overlaySubline === 'string'
                  ? patch.overlaySubline
                  : s.overlay.subline,
              position: patch.overlayPosition ?? s.overlay.position,
            },
            voiceover: {
              ...s.voiceover,
              script: nextScript,
              delivery:
                typeof patch.voDelivery === 'string' ? patch.voDelivery : s.voiceover.delivery,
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
      return data.summary || 'Revision applied.';
    },
    [commit]
  );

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
      if (!res.ok) throw new Error(data.error || 'Could not generate plan.');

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
            accentHex:
              typeof plan.accentHex === 'string' && /^#/.test(plan.accentHex)
                ? plan.accentHex
                : p.brand.accentHex,
            palette:
              Array.isArray(plan.palette) && plan.palette.length >= 3
                ? plan.palette
                : p.brand.palette,
          },
          brief: { ...p.brief, ...(plan.brief || {}) },
          musicTrack: {
            ...p.musicTrack,
            preset: plan.musicPreset || p.musicTrack.preset,
            bpm: Number(plan.musicBpm) || p.musicTrack.bpm,
          },
          voTrack: { ...p.voTrack, style: String(plan.voStyle || p.voTrack.style) },
          scenes: newScenes,
          sfxCues: newSfx,
        })
      );

      if (newScenes[0]) {
        setSelectedSceneId(newScenes[0].id);
        setPlayheadSec(0);
      }
      showNotice('Storyboard plan applied');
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

  const inspectorProps = {
    project,
    selectedScene,
    selectedSfxId,
    activeTab: inspectorTab,
    onChangeTab: setInspectorTab,
    onUpdateScene: (id: string, fn: (scene: Scene) => Scene) => commit((p) => updateSceneById(p, id, fn)),
    onUploadSceneMedia: handleUploadSceneMedia,
    onUploadSceneVo: handleUploadSceneVo,
    onSynthesizeSceneVo: handleSynthesizeSceneVo,
    onReviseScene: handleReviseScene,
    onUpdateVoTrack: (patch: Partial<ProductionProject['voTrack']>) =>
      commit((p) => touchProject({ ...p, voTrack: { ...p.voTrack, ...patch } })),
    onUpdateMusicTrack: (patch: Partial<ProductionProject['musicTrack']>) =>
      commit((p) => touchProject({ ...p, musicTrack: { ...p.musicTrack, ...patch } })),
    onUploadMusicFile: handleUploadMusicFile,
    onUpdateSfxTrack: (patch: Partial<ProductionProject['sfxTrack']>) =>
      commit((p) => touchProject({ ...p, sfxTrack: { ...p.sfxTrack, ...patch } })),
    onAddSfxCue: () =>
      commit((p) =>
        addSfxCue(p, {
          label: 'Sound Effect',
          kind: 'soft-tick',
          timeSec: Number(playheadSec.toFixed(1)),
          durationSec: 0.6,
          gainDb: -8,
          sceneId: selectedScene?.id,
        })
      ),
    onUpdateSfxCue: (cueId: string, patch: Partial<SfxCue>) =>
      commit((p) => updateSfxCue(p, cueId, patch)),
    onDeleteSfxCue: (cueId: string) => {
      commit((p) => deleteSfxCue(p, cueId));
      if (selectedSfxId === cueId) setSelectedSfxId(null);
    },
    onAuditionSfx: (cue: SfxCue) =>
      sharedAudioScheduler.auditionSfx(
        cue,
        project.settings.masterGainDb,
        project.sfxTrack.gainDb
      ),
    onUpdateSettings: (patch: Partial<ProductionProject['settings']>) =>
      commit((p) => touchProject({ ...p, settings: { ...p.settings, ...patch } })),
    onUpdateBrand: (patch: Partial<ProductionProject['brand']>) =>
      commit((p) => touchProject({ ...p, brand: { ...p.brand, ...patch } })),
    onUpdateBrief: (patch: Partial<ProductionProject['brief']>) =>
      commit((p) => touchProject({ ...p, brief: { ...p.brief, ...patch } })),
    onUploadBrandLogo: handleUploadBrandLogo,
    onOpenBriefModal: () => setBriefModalOpen(true),
    voBusySceneId,
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0e0f11] text-[#eceef2]">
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
        onOpenValidation={() => setValidationOpen(true)}
        onOpenExport={() => setExportOpen(true)}
      />

      {/* Desktop workspace */}
      <div className="hidden lg:flex flex-1 min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <PreviewMonitor
            project={project}
            playheadSec={playheadSec}
            isPlaying={isPlaying}
            showGuides={showGuides}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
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
          <MediaOverviewStrip
            project={project}
            selectedSceneId={selectedScene?.id ?? ''}
            onSelectScene={handleSelectScene}
            onToggleTrackMute={(track) =>
              commit((p) =>
                track === 'vo'
                  ? touchProject({ ...p, voTrack: { ...p.voTrack, muted: !p.voTrack.muted } })
                  : touchProject({
                      ...p,
                      musicTrack: { ...p.musicTrack, muted: !p.musicTrack.muted },
                    })
              )
            }
            onOpenAudioSettings={() => setInspectorTab('audio')}
          />
        </div>

        <div className="w-[368px] shrink-0 min-h-0 border-l border-[#23272e]">
          <InspectorPanel {...inspectorProps} />
        </div>
      </div>

      {/* Mobile workspace */}
      <div className="flex lg:hidden flex-1 flex-col min-h-0 overflow-hidden">
        <div className="h-[34vh] min-h-[210px] max-h-[300px] shrink-0 flex flex-col border-b border-[#23272e]">
          <PreviewMonitor
            project={project}
            playheadSec={playheadSec}
            isPlaying={isPlaying}
            showGuides={showGuides}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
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

        {/* Horizontal scene selector */}
        <div className="shrink-0 flex items-center gap-2 overflow-x-auto px-3 py-2 bg-[#141619] border-b border-[#23272e]">
          {ranges.map((r) => {
            const active = r.scene.id === selectedScene?.id;
            return (
              <button
                key={`mob-${r.scene.id}`}
                type="button"
                onClick={() => handleSelectScene(r.scene.id, true)}
                className={`shrink-0 w-[108px] h-[54px] overflow-hidden relative text-left ${
                  active ? 'ring-1 ring-[#d97724]' : 'opacity-80 hover:opacity-100'
                }`}
              >
                {r.scene.mediaUrl && r.scene.mediaType === 'image' && (
                  <img
                    src={r.scene.mediaUrl}
                    alt={r.scene.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-70"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/35" />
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

        {/* Direct Generate / Audio / Settings panel */}
        <div className="flex-1 min-h-0 overflow-hidden">
          <InspectorPanel {...inspectorProps} />
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-[#1c1f24] border border-[#323842] text-[#eceef2] text-[12px] px-3.5 py-1.5 rounded-[2px] shadow-xl"
        >
          {toast}
        </div>
      )}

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
          setInspectorTab('generate');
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
