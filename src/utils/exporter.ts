import type { ColorGrade, ExportCapabilities, ProductionProject, Scene } from '../types/studio';
import { clamp, computeSceneRanges, computeTotalDuration, findSceneAtTime, parseResolution } from './timecode';
import { sharedAudioScheduler } from './audioEngine';

export function detectExportCapabilities(): ExportCapabilities {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return {
      mediaRecorderSupported: false,
      supportedMimeTypes: [],
      preferredMimeType: null,
      containerLabel: 'Unavailable in this browser',
      audioCaptureSupported: false,
    };
  }

  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm',
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  ];

  const supported = candidates.filter((m) => {
    try {
      return MediaRecorder.isTypeSupported(m);
    } catch {
      return false;
    }
  });

  const preferred = supported[0] ?? null;
  const containerLabel = preferred?.startsWith('video/mp4') ? 'MP4 (H.264)' : preferred ? 'WebM (VP9/VP8)' : 'Unsupported';
  const audioCaptureSupported = typeof AudioContext !== 'undefined' && typeof MediaStreamAudioDestinationNode !== 'undefined';

  return {
    mediaRecorderSupported: supported.length > 0,
    supportedMimeTypes: supported,
    preferredMimeType: preferred,
    containerLabel,
    audioCaptureSupported,
  };
}

export function getGradeFilter(grade: ColorGrade): string {
  switch (grade) {
    case 'noir-contrast':
      return 'contrast(1.16) brightness(0.95) saturate(0.82)';
    case 'warm-tungsten':
      return 'contrast(1.06) brightness(0.98) sepia(0.14) saturate(1.08)';
    case 'cool-slate':
      return 'contrast(1.08) brightness(0.96) saturate(0.86) hue-rotate(-6deg)';
    case 'desaturated-editorial':
      return 'contrast(1.04) brightness(0.99) saturate(0.62)';
    case 'neutral-film':
    default:
      return 'contrast(1.04) brightness(0.98) saturate(0.96)';
  }
}

export interface MediaElementCache {
  images: Map<string, HTMLImageElement>;
  videos: Map<string, HTMLVideoElement>;
}

export function drawSceneMedia(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  mediaEl: HTMLImageElement | HTMLVideoElement | null,
  localTimeSec: number,
  width: number,
  height: number,
  alpha = 1,
  offsetX = 0
): void {
  if (alpha <= 0.005) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.translate(offsetX, 0);

  if (!mediaEl) {
    ctx.fillStyle = '#121417';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  const natW = mediaEl instanceof HTMLVideoElement ? mediaEl.videoWidth : mediaEl.naturalWidth;
  const natH = mediaEl instanceof HTMLVideoElement ? mediaEl.videoHeight : mediaEl.naturalHeight;
  if (!natW || !natH) {
    ctx.fillStyle = '#121417';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  const progress = clamp(localTimeSec / Math.max(0.1, scene.durationSec), 0, 1);
  // Subtle eased curve for organic cinema camera movement
  const eased = 0.5 - Math.cos(progress * Math.PI) * 0.5;
  const intensity = clamp(scene.moveIntensity, 0, 1);

  let scale = 1.0;
  let panX = 0;
  let panY = 0;

  switch (scene.cameraMove) {
    case 'push-in':
      scale = 1 + 0.14 * intensity * eased;
      break;
    case 'pull-out':
      scale = 1 + 0.14 * intensity * (1 - eased);
      break;
    case 'pan-left':
      scale = 1 + 0.12 * intensity;
      panX = (0.5 - eased) * 0.07 * intensity;
      break;
    case 'pan-right':
      scale = 1 + 0.12 * intensity;
      panX = (eased - 0.5) * 0.07 * intensity;
      break;
    case 'tilt-up':
      scale = 1 + 0.12 * intensity;
      panY = (0.5 - eased) * 0.06 * intensity;
      break;
    case 'tilt-down':
      scale = 1 + 0.12 * intensity;
      panY = (eased - 0.5) * 0.06 * intensity;
      break;
    case 'static':
    default:
      scale = 1.0;
      break;
  }

  // Cover-fit source aspect ratio cleanly without distortion
  const canvasRatio = width / height;
  const mediaRatio = natW / natH;
  let drawW = width;
  let drawH = height;
  if (mediaRatio > canvasRatio) {
    drawH = height;
    drawW = height * mediaRatio;
  } else {
    drawW = width;
    drawH = width / mediaRatio;
  }
  drawW *= scale;
  drawH *= scale;

  const x = (width - drawW) / 2 + panX * drawW;
  const y = (height - drawH) / 2 + panY * drawH;

  ctx.filter = getGradeFilter(scene.colorGrade);
  ctx.drawImage(mediaEl, x, y, drawW, drawH);
  ctx.filter = 'none';

  // Subtle edge vignette for cohesive theatrical tone
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.34,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(8,9,11,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}

export function drawSceneOverlay(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  project: ProductionProject,
  localTimeSec: number,
  width: number,
  height: number
): void {
  const { headline, subline, position, scale, showBrandMark } = scene.overlay;
  if (!headline.trim() && !subline.trim() && !showBrandMark) return;

  const fadeIn = clamp(localTimeSec / 0.5, 0, 1);
  const fadeOut = clamp((scene.durationSec - localTimeSec) / 0.45, 0, 1);
  const opacity = Math.min(fadeIn, fadeOut);
  if (opacity <= 0.01) return;

  const padX = Math.round(width * 0.075);
  const padY = Math.round(height * 0.09);
  const baseUnit = Math.min(width, height);
  const titleSize = Math.round(baseUnit * 0.056 * clamp(scale, 0.7, 1.4));
  const subSize = Math.round(baseUnit * 0.024 * clamp(scale, 0.7, 1.4));

  ctx.save();
  ctx.globalAlpha = opacity;

  // Measured contrast scrim so typography reads clearly across luminance levels
  if (position === 'end-frame-left') {
    const scrim = ctx.createLinearGradient(0, 0, width * 0.62, 0);
    scrim.addColorStop(0, 'rgba(8, 9, 11, 0.78)');
    scrim.addColorStop(0.65, 'rgba(8, 9, 11, 0.35)');
    scrim.addColorStop(1, 'rgba(8, 9, 11, 0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
  } else if (position === 'bottom-left' || position === 'bottom-center') {
    const scrim = ctx.createLinearGradient(0, height * 0.62, 0, height);
    scrim.addColorStop(0, 'rgba(8, 9, 11, 0)');
    scrim.addColorStop(1, 'rgba(8, 9, 11, 0.74)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, height * 0.6, width, height * 0.4);
  }

  let anchorX = padX;
  let anchorY = height - padY;
  let align: CanvasTextAlign = 'left';

  if (position === 'bottom-center') {
    anchorX = width / 2;
    anchorY = height - padY;
    align = 'center';
  } else if (position === 'center') {
    anchorX = width / 2;
    anchorY = height / 2;
    align = 'center';
  } else if (position === 'left-third' || position === 'end-frame-left') {
    anchorX = padX;
    anchorY = height * 0.5;
    align = 'left';
  }

  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';

  const drawText = headline.trim() || (showBrandMark ? project.brand.name : '');
  const drawSub = subline.trim() || (showBrandMark ? project.brand.productLine : '');

  // Subtle accent rule above brand lockup
  if (showBrandMark) {
    ctx.fillStyle = project.brand.accentHex || '#d97724';
    const ruleW = Math.round(baseUnit * 0.065);
    const ruleX = align === 'center' ? anchorX - ruleW / 2 : anchorX;
    const ruleY = anchorY - titleSize * 1.15;
    ctx.fillRect(ruleX, ruleY, ruleW, Math.max(2, Math.round(baseUnit * 0.004)));
  }

  if (drawText) {
    ctx.font = `600 ${titleSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    ctx.fillStyle = '#eceef2';
    ctx.letterSpacing = showBrandMark ? '0.18em' : '0.01em';
    ctx.fillText(drawText, anchorX, position === 'end-frame-left' || position === 'left-third' ? anchorY : anchorY - subSize * 1.45, width * 0.8);
  }

  if (drawSub) {
    ctx.font = `400 ${subSize}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = 'rgba(236, 238, 242, 0.78)';
    ctx.letterSpacing = showBrandMark ? '0.12em' : '0.02em';
    ctx.fillText(drawSub, anchorX, position === 'end-frame-left' || position === 'left-third' ? anchorY + subSize * 1.8 : anchorY, width * 0.8);
  }

  ctx.restore();
}

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  project: ProductionProject,
  timeSec: number,
  width: number,
  height: number,
  mediaCache: MediaElementCache,
  showGuides = false
): void {
  ctx.fillStyle = '#0a0b0d';
  ctx.fillRect(0, 0, width, height);

  const ranges = computeSceneRanges(project.scenes);
  const current = findSceneAtTime(ranges, timeSec);
  if (!current) return;

  const localT = clamp(timeSec - current.startSec, 0, current.scene.durationSec);
  const transDur = current.scene.transitionIn === 'cut' ? 0 : Math.min(current.scene.transitionDurationSec, current.scene.durationSec * 0.45);
  const prevRange = current.index > 0 ? ranges[current.index - 1] : null;

  const getMedia = (scene: Scene) =>
    scene.mediaType === 'video'
      ? mediaCache.videos.get(scene.mediaUrl) ?? null
      : mediaCache.images.get(scene.mediaUrl) ?? null;

  if (transDur > 0 && localT < transDur) {
    const t = clamp(localT / transDur, 0, 1);
    const eased = 0.5 - Math.cos(t * Math.PI) * 0.5;
    if (current.scene.transitionIn === 'cross-dissolve' && prevRange) {
      drawSceneMedia(ctx, prevRange.scene, getMedia(prevRange.scene), prevRange.scene.durationSec, width, height, 1 - eased);
      drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, eased);
    } else if (current.scene.transitionIn === 'slide-left' && prevRange) {
      drawSceneMedia(ctx, prevRange.scene, getMedia(prevRange.scene), prevRange.scene.durationSec, width, height, 1, -width * eased);
      drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, 1, width * (1 - eased));
    } else if (current.scene.transitionIn === 'dip-black') {
      if (t < 0.5 && prevRange) {
        drawSceneMedia(ctx, prevRange.scene, getMedia(prevRange.scene), prevRange.scene.durationSec, width, height, 1 - t * 2);
      } else {
        drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, Math.max(0, (t - 0.5) * 2));
      }
    } else if (current.scene.transitionIn === 'dip-white') {
      drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, 1);
      ctx.fillStyle = `rgba(245,246,248,${1 - eased})`;
      ctx.fillRect(0, 0, width, height);
    } else {
      drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, 1);
    }
  } else {
    drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, 1);
  }

  drawSceneOverlay(ctx, current.scene, project, localT, width, height);

  if (showGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(236, 238, 242, 0.24)';
    ctx.lineWidth = Math.max(1, width / 1280);
    // Title-safe 80% box
    ctx.strokeRect(width * 0.1, height * 0.1, width * 0.8, height * 0.8);
    // Rule-of-thirds grid
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(236, 238, 242, 0.16)';
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo((width * i) / 3, 0);
      ctx.lineTo((width * i) / 3, height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (height * i) / 3);
      ctx.lineTo(width, (height * i) / 3);
      ctx.stroke();
    }
    ctx.restore();
  }
}

async function preloadMediaForExport(project: ProductionProject): Promise<MediaElementCache> {
  const images = new Map<string, HTMLImageElement>();
  const videos = new Map<string, HTMLVideoElement>();
  const unique = new Map<string, 'image' | 'video'>();
  project.scenes.forEach((s) => {
    if (s.mediaUrl) unique.set(s.mediaUrl, s.mediaType);
  });

  await Promise.all(
    Array.from(unique.entries()).map(
      ([url, type]) =>
        new Promise<void>((resolve) => {
          if (type === 'video') {
            const v = document.createElement('video');
            v.crossOrigin = 'anonymous';
            v.muted = true;
            v.playsInline = true;
            v.preload = 'auto';
            v.src = url;
            v.onloadeddata = () => {
              videos.set(url, v);
              resolve();
            };
            v.onerror = () => resolve();
          } else {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              images.set(url, img);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = url;
          }
        })
    )
  );
  return { images, videos };
}

export async function exportProjectVideo(
  project: ProductionProject,
  onProgress: (ratio: number, statusText: string) => void,
  signal: AbortSignal
): Promise<{ blob: Blob; mimeType: string; filename: string; durationSec: number }> {
  const caps = detectExportCapabilities();
  if (!caps.mediaRecorderSupported || !caps.preferredMimeType) {
    throw new Error('This browser does not support MediaRecorder video export.');
  }

  const { width, height } = parseResolution(project.settings.resolution, project.settings.aspectRatio);
  const fps = project.settings.frameRate;
  const totalDur = computeTotalDuration(project.scenes);

  onProgress(0.02, 'Preloading visual assets…');
  const cache = await preloadMediaForExport(project);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize 2D export canvas.');

  const videoStream = canvas.captureStream(fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

  // Capture mixed Web Audio stream into the recording
  let destNode: MediaStreamAudioDestinationNode | null = null;
  if (caps.audioCaptureSupported && !project.settings.masterMuted) {
    const audioCtx = sharedAudioScheduler.ensureContext();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    destNode = audioCtx.createMediaStreamDestination();
    tracks.push(...destNode.stream.getAudioTracks());
  }

  const combined = new MediaStream(tracks);
  const mimeType = caps.preferredMimeType;
  const recorder = new MediaRecorder(combined, {
    mimeType,
    videoBitsPerSecond: width >= 1920 ? 8_000_000 : 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('MediaRecorder encountered an encoding error.'));
  });

  onProgress(0.05, 'Starting real-time render pass…');
  renderFrameToCanvas(ctx, project, 0, width, height, cache, false);

  if (destNode) {
    await sharedAudioScheduler.start(project, 0, destNode);
  }

  recorder.start(200);
  const startWall = performance.now();

  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (signal.aborted) {
        sharedAudioScheduler.stop();
        if (recorder.state !== 'inactive') recorder.stop();
        reject(new Error('Export cancelled.'));
        return;
      }
      const elapsed = (performance.now() - startWall) / 1000;
      const clampedT = Math.min(elapsed, totalDur);
      renderFrameToCanvas(ctx, project, clampedT, width, height, cache, false);
      onProgress(clamp(0.05 + (clampedT / Math.max(0.1, totalDur)) * 0.92, 0, 0.97), `Rendering ${clampedT.toFixed(1)}s / ${totalDur.toFixed(1)}s`);

      if (elapsed >= totalDur) {
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  sharedAudioScheduler.stop();
  if (recorder.state !== 'inactive') recorder.stop();

  onProgress(0.98, 'Finalizing container…');
  const blob = await donePromise;
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'export';
  onProgress(1, 'Complete');

  return {
    blob,
    mimeType,
    filename: `${safeName}-${width}x${height}-${fps}fps.${ext}`,
    durationSec: totalDur,
  };
}
