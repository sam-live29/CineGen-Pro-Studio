import type { AspectRatio } from '../types/studio';

export interface StageRect {
  width: number;
  height: number;
}

const VALID_ASPECTS: readonly AspectRatio[] = ['16:9', '9:16', '1:1', '4:5'];

export function resolveStageAspect(fallback: AspectRatio, search?: string): AspectRatio {
  if (!search) return fallback;
  try {
    const raw = new URLSearchParams(search).get('aspect')?.trim() as AspectRatio | null;
    if (raw && VALID_ASPECTS.includes(raw)) {
      return raw;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

/**
 * Computes the largest rectangle matching mediaW:mediaH that fits inside
 * containerW × containerH (minus outer padding) without stretching, bending,
 * or clipping across arbitrary viewports, headers, or custom iframes.
 */
export function computeFittedStageRect(
  containerW: number,
  containerH: number,
  mediaW: number,
  mediaH: number,
  paddingPx = 0
): StageRect {
  const safeContainerW = Number.isFinite(containerW) ? Math.max(0, containerW - paddingPx * 2) : 0;
  const safeContainerH = Number.isFinite(containerH) ? Math.max(0, containerH - paddingPx * 2) : 0;
  if (safeContainerW === 0 || safeContainerH === 0) {
    return { width: 0, height: 0 };
  }

  const safeMediaW = Number.isFinite(mediaW) && mediaW > 0 ? mediaW : 16;
  const safeMediaH = Number.isFinite(mediaH) && mediaH > 0 ? mediaH : 9;
  const targetRatio = safeMediaW / safeMediaH;
  const containerRatio = safeContainerW / safeContainerH;

  if (containerRatio > targetRatio) {
    const height = Math.floor(safeContainerH);
    const width = Math.floor(height * targetRatio);
    return { width, height };
  }

  const width = Math.floor(safeContainerW);
  const height = Math.floor(width / targetRatio);
  return { width, height };
}
