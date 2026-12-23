import type { AspectRatio, CameraMove, ProductionProject } from '../types/studio';
import { computeSceneRanges } from './timecode';

export interface SceneImagePromptOptions {
  subject: string;
  aspectRatio: AspectRatio;
  styleDirection: string;
  palette: string[];
  lighting: string;
  negativeSpace?: 'bottom' | 'left' | 'lower-half' | 'centered';
  allowLogoMark?: boolean;
}

/**
 * Builds a cohesive, locked-palette, watermark-free image prompt tailored for
 * crisp video frames with reserved negative space for canvas typography overlays.
 */
export function buildSceneImagePrompt(opts: SceneImagePromptOptions): string {
  const ratioLabel =
    opts.aspectRatio === '9:16'
      ? 'vertical 9:16 composition'
      : opts.aspectRatio === '4:5'
        ? 'portrait 4:5 composition'
        : opts.aspectRatio === '1:1'
          ? 'square 1:1 composition'
          : 'widescreen 16:9 composition';

  const spaceNote =
    opts.negativeSpace === 'lower-half'
      ? 'Upper-middle third holds the focal icon mark; lower 55% of the frame is completely clean untouched negative space.'
      : opts.negativeSpace === 'left'
        ? 'Primary subject balanced on the right side; left 42% of the frame is clean uncluttered negative space for text.'
        : opts.negativeSpace === 'centered'
          ? 'Balanced centered composition with generous clean margins on all sides.'
          : 'Primary subject composed cleanly in the upper two-thirds; lower 28% of the frame is uncluttered negative space for captions.';

  const paletteNote = opts.palette.length > 0 ? `Locked color palette: ${opts.palette.join(', ')}.` : '';
  const textGuard = opts.allowLogoMark
    ? 'Strictly no readable text, no letters, no words, no numbers, no watermark.'
    : 'Strictly no readable text, no letters, no words, no numbers, no logos, no watermark.';

  return [
    `${opts.styleDirection.trim()}, ${ratioLabel}.`,
    `Lighting: ${opts.lighting.trim()}.`,
    paletteNote,
    `Subject: ${opts.subject.trim()}.`,
    spaceNote,
    textGuard,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Estimates natural speaking time for a narration line including light pauses
 * at commas and sentence boundaries (default 130 WPM).
 */
export function estimateSpeechDurationSec(script: string, wpm = 130): number {
  const clean = script.trim();
  if (!clean) return 0;
  const words = clean.split(/\s+/).filter(Boolean).length;
  const safeWpm = Math.max(80, Math.min(200, wpm));
  const baseSec = (words / safeWpm) * 60;
  const commaCount = (clean.match(/[,;—–-]/g) || []).length;
  const sentencePauseCount = Math.max(0, (clean.match(/[.!?]+/g) || []).length - 1);
  return Number((baseSec + commaCount * 0.14 + sentencePauseCount * 0.24).toFixed(2));
}

/**
 * Allocates exact frame-snapped scene durations that sum strictly to totalDurationSec
 * (eliminating rounding drift like 9.97s or 10.03s).
 */
export function allocateSceneDurations(
  weights: number[],
  totalDurationSec: number,
  fps = 30
): number[] {
  if (weights.length === 0 || totalDurationSec <= 0) return [];
  const safeFps = Math.max(1, fps);
  const totalFrames = Math.round(totalDurationSec * safeFps);
  const safeWeights = weights.map((w) => Math.max(0.01, Number.isFinite(w) ? w : 1));
  const weightSum = safeWeights.reduce((acc, w) => acc + w, 0);

  const rawFrames = safeWeights.map((w) => (w / weightSum) * totalFrames);
  const floorFrames = rawFrames.map((f) => Math.floor(f));
  let remainder = totalFrames - floorFrames.reduce((acc, f) => acc + f, 0);

  const order = rawFrames
    .map((f, idx) => ({ idx, frac: f - floorFrames[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < order.length && remainder > 0; i++) {
    floorFrames[order[i].idx] += 1;
    remainder -= 1;
  }

  return floorFrames.map((frames) => Number((frames / safeFps).toFixed(4)));
}

/**
 * Returns a balanced, non-repeating sequence of complementary camera moves
 * (optionally holding the final logo/CTA frame static).
 */
export function suggestCameraSequence(
  sceneCount: number,
  includeStaticEndFrame = true
): CameraMove[] {
  const pool: CameraMove[] = ['tilt-up', 'push-in', 'pan-right', 'pull-out', 'pan-left', 'zoom-drift'];
  const out: CameraMove[] = [];
  for (let i = 0; i < sceneCount; i++) {
    if (includeStaticEndFrame && sceneCount > 1 && i === sceneCount - 1) {
      out.push('static');
    } else {
      out.push(pool[i % pool.length]);
    }
  }
  return out;
}

function formatSubtitleTimestamp(sec: number, decimalSep: ',' | '.'): string {
  const safe = Math.max(0, sec);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}${decimalSep}${pad(ms % 1000, 3)}`;
}

/**
 * Exports clean time-synced SRT subtitles from scene voiceover scripts.
 */
export function generateSubtitlesSrt(project: ProductionProject): string {
  const ranges = computeSceneRanges(project.scenes);
  const blocks: string[] = [];
  let cueIndex = 1;

  for (const r of ranges) {
    const text = r.scene.voiceover.script.trim();
    if (!text) continue;
    const start = r.startSec + r.scene.voiceover.startOffsetSec;
    const dur =
      r.scene.voiceover.actualDurationSec && r.scene.voiceover.actualDurationSec > 0
        ? r.scene.voiceover.actualDurationSec
        : estimateSpeechDurationSec(text);
    const end = Math.min(r.endSec, Math.max(start + 0.4, start + dur));
    blocks.push(
      `${cueIndex}\n${formatSubtitleTimestamp(start, ',')} --> ${formatSubtitleTimestamp(end, ',')}\n${text}`
    );
    cueIndex++;
  }

  return blocks.join('\n\n') + (blocks.length > 0 ? '\n' : '');
}

/**
 * Exports clean time-synced WebVTT subtitles from scene voiceover scripts.
 */
export function generateSubtitlesVtt(project: ProductionProject): string {
  const ranges = computeSceneRanges(project.scenes);
  const blocks: string[] = ['WEBVTT'];

  for (const r of ranges) {
    const text = r.scene.voiceover.script.trim();
    if (!text) continue;
    const start = r.startSec + r.scene.voiceover.startOffsetSec;
    const dur =
      r.scene.voiceover.actualDurationSec && r.scene.voiceover.actualDurationSec > 0
        ? r.scene.voiceover.actualDurationSec
        : estimateSpeechDurationSec(text);
    const end = Math.min(r.endSec, Math.max(start + 0.4, start + dur));
    blocks.push(
      `${formatSubtitleTimestamp(start, '.')} --> ${formatSubtitleTimestamp(end, '.')}\n${text}`
    );
  }

  return blocks.join('\n\n') + '\n';
}
