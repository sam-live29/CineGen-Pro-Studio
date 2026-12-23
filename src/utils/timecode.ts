import type { AspectRatio, Scene, SceneRange, VoFitResult } from '../types/studio';

export const RESOLUTION_PRESETS: Record<AspectRatio, { label: string; width: number; height: number }[]> = {
  '16:9': [
    { label: '1920x1080', width: 1920, height: 1080 },
    { label: '1280x720', width: 1280, height: 720 },
  ],
  '9:16': [
    { label: '1080x1920', width: 1080, height: 1920 },
    { label: '720x1280', width: 720, height: 1280 },
  ],
  '1:1': [
    { label: '1080x1080', width: 1080, height: 1080 },
    { label: '720x720', width: 720, height: 720 },
  ],
  '4:5': [
    { label: '1080x1350', width: 1080, height: 1350 },
    { label: '720x900', width: 720, height: 900 },
  ],
};

export function parseResolution(resolution: string, aspectRatio: AspectRatio): { width: number; height: number } {
  const match = /^(\d+)x(\d+)$/.exec(resolution.trim());
  if (match) {
    return { width: Number(match[1]), height: Number(match[2]) };
  }
  return RESOLUTION_PRESETS[aspectRatio][0];
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function formatTimecode(seconds: number, fps = 24): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const safeFps = Math.max(1, Math.round(fps));
  const totalFrames = Math.floor(safe * safeFps + 1e-6);
  const frames = totalFrames % safeFps;
  const totalSeconds = Math.floor(totalFrames / safeFps);
  const secs = totalSeconds % 60;
  const mins = Math.floor(totalSeconds / 60) % 60;
  const hrs = Math.floor(totalSeconds / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
}

export function formatClockTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const secs = safe % 60;
  const mins = Math.floor(safe / 60) % 60;
  const hrs = Math.floor(safe / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${mins}:${pad(secs)}`;
}

export function formatShortDuration(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  return `${safe.toFixed(1)}s`;
}

export function snapToFrame(seconds: number, fps: number): number {
  const safeFps = Math.max(1, fps);
  return Math.round(Math.max(0, seconds) * safeFps) / safeFps;
}

export function computeSceneRanges(scenes: Scene[]): SceneRange[] {
  let cursor = 0;
  return scenes.map((scene, index) => {
    const startSec = Number(cursor.toFixed(3));
    const endSec = Number((cursor + Math.max(0, scene.durationSec)).toFixed(3));
    cursor = endSec;
    return { scene, index, startSec, endSec };
  });
}

export function computeTotalDuration(scenes: Scene[]): number {
  return Number(scenes.reduce((acc, s) => acc + Math.max(0, s.durationSec), 0).toFixed(3));
}

export function findSceneAtTime(ranges: SceneRange[], timeSec: number): SceneRange | null {
  if (ranges.length === 0) return null;
  const clampedTime = Math.max(0, timeSec);
  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    if (clampedTime >= r.startSec && clampedTime < r.endSec) {
      return r;
    }
  }
  return ranges[ranges.length - 1];
}

export function evaluateVoiceoverFit(scene: Scene, targetWpm = 140): VoFitResult {
  const raw = scene.voiceover.script.trim();
  const words = raw.length === 0 ? [] : raw.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const availableSec = Math.max(0, scene.durationSec - scene.voiceover.startOffsetSec - 0.15);

  if (wordCount === 0 && !scene.voiceover.actualDurationSec) {
    return { wordCount: 0, estimatedSec: 0, availableSec, wpm: 0, status: 'ok' };
  }

  const estimatedSec =
    scene.voiceover.actualDurationSec && scene.voiceover.actualDurationSec > 0
      ? Number(scene.voiceover.actualDurationSec.toFixed(2))
      : Number(((wordCount / targetWpm) * 60).toFixed(2));

  const wpm = availableSec > 0 ? Math.round((wordCount / availableSec) * 60) : 999;

  if (estimatedSec > availableSec + 0.15 || wpm > 175) {
    return { wordCount, estimatedSec, availableSec, wpm, status: 'overflow' };
  }
  if (estimatedSec > availableSec * 0.9 || wpm > 155) {
    return { wordCount, estimatedSec, availableSec, wpm, status: 'tight' };
  }
  return { wordCount, estimatedSec, availableSec, wpm, status: 'ok' };
}

export function dbToGain(db: number): number {
  if (db <= -48) return 0;
  return Math.pow(10, db / 20);
}
