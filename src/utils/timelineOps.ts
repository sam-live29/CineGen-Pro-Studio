import type { ProductionProject, Scene, SfxCue } from '../types/studio';
import { clamp, computeSceneRanges, computeTotalDuration, dbToGain } from './timecode';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function touchProject(project: ProductionProject): ProductionProject {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Surgically modifies only the targeted scene while preserving all other scenes,
 * assets, timing, brand settings, and audio tracks intact.
 */
export function updateSceneById(
  project: ProductionProject,
  sceneId: string,
  patch: Partial<Scene> | ((scene: Scene) => Scene)
): ProductionProject {
  let changed = false;
  const scenes = project.scenes.map((scene) => {
    if (scene.id !== sceneId) return scene;
    changed = true;
    return typeof patch === 'function' ? patch(scene) : { ...scene, ...patch };
  });
  if (!changed) return project;
  return touchProject({ ...project, scenes });
}

export function resizeSceneDuration(
  project: ProductionProject,
  sceneId: string,
  durationSec: number
): ProductionProject {
  const safeDuration = Number(clamp(durationSec, 1, 60).toFixed(2));
  return updateSceneById(project, sceneId, (scene) => ({
    ...scene,
    durationSec: safeDuration,
    transitionDurationSec: Math.min(scene.transitionDurationSec, Number((safeDuration * 0.45).toFixed(2))),
  }));
}

export function reorderScenes(
  project: ProductionProject,
  fromIndex: number,
  toIndex: number
): ProductionProject {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= project.scenes.length ||
    toIndex >= project.scenes.length ||
    fromIndex === toIndex
  ) {
    return project;
  }
  const scenes = [...project.scenes];
  const [moved] = scenes.splice(fromIndex, 1);
  scenes.splice(toIndex, 0, moved);
  return touchProject({ ...project, scenes });
}

export function duplicateScene(project: ProductionProject, sceneId: string): { project: ProductionProject; newSceneId: string | null } {
  const idx = project.scenes.findIndex((s) => s.id === sceneId);
  if (idx === -1) return { project, newSceneId: null };
  const original = project.scenes[idx];
  const newSceneId = makeId('scene');
  const copy: Scene = {
    ...original,
    id: newSceneId,
    title: `${original.title} (Copy)`,
    overlay: { ...original.overlay },
    voiceover: { ...original.voiceover },
  };
  const scenes = [...project.scenes];
  scenes.splice(idx + 1, 0, copy);
  return { project: touchProject({ ...project, scenes }), newSceneId };
}

export function deleteScene(project: ProductionProject, sceneId: string): ProductionProject {
  if (project.scenes.length <= 1) return project;
  const scenes = project.scenes.filter((s) => s.id !== sceneId);
  if (scenes.length === project.scenes.length) return project;
  const sfxCues = project.sfxCues.filter((c) => c.sceneId !== sceneId);
  return touchProject({ ...project, scenes, sfxCues });
}

export function addBlankScene(project: ProductionProject, afterSceneId?: string): { project: ProductionProject; newSceneId: string } {
  const newSceneId = makeId('scene');
  const reference = project.scenes[project.scenes.length - 1];
  const newScene: Scene = {
    id: newSceneId,
    title: `Scene ${String(project.scenes.length + 1).padStart(2, '0')}`,
    durationSec: 4,
    mediaType: 'image',
    mediaUrl: reference?.mediaUrl || '',
    cameraMove: 'static',
    moveIntensity: 0.25,
    framing: reference?.framing || '50mm Medium Close-Up',
    lighting: reference?.lighting || 'Soft directional studio key',
    composition: 'Balanced negative space matching sequence continuity',
    visualNotes: 'Replace frame via upload or prompt revision.',
    colorGrade: reference?.colorGrade || 'neutral-film',
    transitionIn: 'cross-dissolve',
    transitionDurationSec: 0.5,
    overlay: {
      headline: '',
      subline: '',
      position: 'bottom-left',
      scale: 1,
      showBrandMark: false,
    },
    voiceover: {
      script: '',
      delivery: 'Calm, restrained',
      startOffsetSec: 0.3,
      source: 'script-only',
    },
  };
  const scenes = [...project.scenes];
  if (afterSceneId) {
    const idx = scenes.findIndex((s) => s.id === afterSceneId);
    if (idx >= 0) {
      scenes.splice(idx + 1, 0, newScene);
      return { project: touchProject({ ...project, scenes }), newSceneId };
    }
  }
  scenes.push(newScene);
  return { project: touchProject({ ...project, scenes }), newSceneId };
}

export function splitSceneAtTime(
  project: ProductionProject,
  playheadSec: number
): { project: ProductionProject; newSceneId: string | null } {
  const ranges = computeSceneRanges(project.scenes);
  const hit = ranges.find((r) => playheadSec > r.startSec + 0.5 && playheadSec < r.endSec - 0.5);
  if (!hit) return { project, newSceneId: null };

  const leftDuration = Number((playheadSec - hit.startSec).toFixed(2));
  const rightDuration = Number((hit.endSec - playheadSec).toFixed(2));
  const newSceneId = makeId('scene');

  const firstPart: Scene = {
    ...hit.scene,
    durationSec: leftDuration,
    overlay: { ...hit.scene.overlay },
    voiceover: { ...hit.scene.voiceover },
  };
  const secondPart: Scene = {
    ...hit.scene,
    id: newSceneId,
    title: `${hit.scene.title} B`,
    durationSec: rightDuration,
    transitionIn: 'cut',
    transitionDurationSec: 0,
    overlay: { ...hit.scene.overlay, headline: '', subline: '' },
    voiceover: {
      script: '',
      delivery: hit.scene.voiceover.delivery,
      startOffsetSec: 0.2,
      source: 'script-only',
    },
  };

  const scenes = [...project.scenes];
  scenes.splice(hit.index, 1, firstPart, secondPart);
  return { project: touchProject({ ...project, scenes }), newSceneId };
}

export function addSfxCue(project: ProductionProject, cue: Omit<SfxCue, 'id'>): ProductionProject {
  const total = Math.max(1, computeTotalDuration(project.scenes));
  const created: SfxCue = {
    ...cue,
    id: makeId('sfx'),
    timeSec: Number(clamp(cue.timeSec, 0, Math.max(0, total - 0.1)).toFixed(2)),
    durationSec: Number(clamp(cue.durationSec, 0.1, 10).toFixed(2)),
    gainDb: clamp(cue.gainDb, -30, 6),
  };
  return touchProject({ ...project, sfxCues: [...project.sfxCues, created] });
}

export function updateSfxCue(project: ProductionProject, cueId: string, patch: Partial<SfxCue>): ProductionProject {
  return touchProject({
    ...project,
    sfxCues: project.sfxCues.map((cue) => (cue.id === cueId ? { ...cue, ...patch } : cue)),
  });
}

export function deleteSfxCue(project: ProductionProject, cueId: string): ProductionProject {
  return touchProject({
    ...project,
    sfxCues: project.sfxCues.filter((cue) => cue.id !== cueId),
  });
}

/**
 * Computes effective music gain multiplier at timeSec accounting for
 * fade-in, fade-out, voiceover auto-ducking, and track mute/solo rules.
 */
export function computeMusicGainAtTime(project: ProductionProject, timeSec: number): number {
  const { musicTrack, voTrack, sfxTrack, settings } = project;
  if (settings.masterMuted || musicTrack.muted) return 0;

  const anySolo = voTrack.solo || musicTrack.solo || sfxTrack.solo;
  if (anySolo && !musicTrack.solo) return 0;

  const total = Math.max(0.5, computeTotalDuration(project.scenes));
  let base = dbToGain(musicTrack.gainDb) * dbToGain(settings.masterGainDb);

  if (musicTrack.fadeInSec > 0 && timeSec < musicTrack.fadeInSec) {
    base *= clamp(timeSec / musicTrack.fadeInSec, 0, 1);
  }
  if (musicTrack.fadeOutSec > 0 && timeSec > total - musicTrack.fadeOutSec) {
    base *= clamp((total - timeSec) / musicTrack.fadeOutSec, 0, 1);
  }

  // Smooth auto-ducking under active voiceover regions
  if (!voTrack.muted && voTrack.duckingDb < 0) {
    const ranges = computeSceneRanges(project.scenes);
    const ramp = 0.25;
    let maxDuckFactor = 0;
    for (const r of ranges) {
      const hasVo = r.scene.voiceover.script.trim().length > 0 || Boolean(r.scene.voiceover.audioUrl);
      if (!hasVo) continue;
      const voStart = r.startSec + r.scene.voiceover.startOffsetSec;
      const estLen = r.scene.voiceover.actualDurationSec || Math.max(1.2, (r.scene.voiceover.script.trim().split(/\s+/).length / 140) * 60);
      const voEnd = Math.min(r.endSec, voStart + estLen);
      if (timeSec >= voStart - ramp && timeSec <= voEnd + ramp) {
        let factor = 1;
        if (timeSec < voStart) factor = (timeSec - (voStart - ramp)) / ramp;
        else if (timeSec > voEnd) factor = (voEnd + ramp - timeSec) / ramp;
        maxDuckFactor = Math.max(maxDuckFactor, clamp(factor, 0, 1));
      }
    }
    if (maxDuckFactor > 0) {
      const duckGain = dbToGain(voTrack.duckingDb);
      base *= 1 - maxDuckFactor * (1 - duckGain);
    }
  }

  return clamp(base, 0, 2);
}

/**
 * Generates deterministic synthetic waveform bars from a string seed (script text)
 * purely for visual pacing representation when real audio buffer peaks are unavailable.
 */
export function buildScriptPacingEnvelope(text: string, bars = 40): number[] {
  const clean = text.trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const out: number[] = [];
  for (let i = 0; i < bars; i++) {
    const t = i / Math.max(1, bars - 1);
    const wordIdx = Math.min(words.length - 1, Math.floor(t * words.length));
    const w = words[wordIdx] || '';
    const isPause = /[,.;:—-]$/.test(w);
    const phase = Math.sin(i * 1.45 + w.length * 0.7) * 0.5 + 0.5;
    const base = isPause && (i % 4 === 3) ? 0.14 : 0.35 + phase * 0.52;
    out.push(Number(clamp(base, 0.1, 0.95).toFixed(2)));
  }
  return out;
}
