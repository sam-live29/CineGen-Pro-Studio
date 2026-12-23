import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import type { ColorGrade, ExportCapabilities, ProductionProject, Scene } from '../types/studio';
import { clamp, computeSceneRanges, computeTotalDuration, findSceneAtTime, parseResolution } from './timecode';
import { sharedAudioScheduler } from './audioEngine';

function isWebCodecsAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined'
  );
}

export function detectExportCapabilities(): ExportCapabilities {
  if (typeof window === 'undefined') {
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

  const hasMediaRecorder = typeof MediaRecorder !== 'undefined';
  const supported = hasMediaRecorder
    ? candidates.filter((m) => {
        try {
          return MediaRecorder.isTypeSupported(m);
        } catch {
          return false;
        }
      })
    : [];

  const webCodecs = isWebCodecsAvailable();
  const preferred = webCodecs ? 'video/mp4' : (supported[0] ?? null);
  const containerLabel = webCodecs
    ? 'MP4 (H.264)'
    : preferred?.startsWith('video/mp4')
      ? 'MP4 (H.264)'
      : preferred
        ? 'WebM (VP9/VP8)'
        : 'Unsupported';
  const audioCaptureSupported =
    typeof AudioContext !== 'undefined' &&
    (typeof OfflineAudioContext !== 'undefined' || typeof MediaStreamAudioDestinationNode !== 'undefined');

  return {
    mediaRecorderSupported: webCodecs || supported.length > 0,
    supportedMimeTypes: webCodecs ? ['video/mp4', ...supported] : supported,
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

  // Subtle edge vignette for dark theatrical grades (skipped on clean light frames)
  if (scene.overlay.vignette !== false) {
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
  }

  ctx.restore();
}

export function drawSceneOverlay(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  project: ProductionProject,
  localTimeSec: number,
  width: number,
  height: number,
  brandLogoEl: HTMLImageElement | null = null
): void {
  const { headline, subline, urlLine, position, scale, showBrandMark, tone } = scene.overlay;
  if (!headline.trim() && !subline.trim() && !(urlLine && urlLine.trim()) && !showBrandMark) return;

  const isHardOpen = scene.transitionIn === 'cut';
  const fadeIn = isHardOpen ? 1 : clamp(localTimeSec / 0.35, 0, 1);
  const fadeOut = clamp((scene.durationSec - localTimeSec) / 0.3, 0, 1);
  const opacity = Math.min(fadeIn, fadeOut);
  if (opacity <= 0.01) return;

  const isDarkInk = tone === 'dark';
  const riseProgress = isHardOpen ? 1 : clamp(localTimeSec / 0.45, 0, 1);
  const riseEased = 1 - Math.pow(1 - riseProgress, 3);
  const baseUnit = Math.min(width, height);
  const riseOffset = (1 - riseEased) * baseUnit * 0.025;

  const padX = Math.round(width * 0.075);
  const titleSize = Math.round(baseUnit * (showBrandMark ? 0.08 : 0.056) * clamp(scale, 0.7, 1.4));
  const subSize = Math.round(baseUnit * (showBrandMark ? 0.036 : 0.024) * clamp(scale, 0.7, 1.4));
  const urlSize = Math.round(baseUnit * 0.027 * clamp(scale, 0.7, 1.4));

  ctx.save();
  ctx.globalAlpha = opacity;

  // Measured contrast scrim matched to light or dark frame tone
  if (position === 'end-frame-left') {
    const scrim = ctx.createLinearGradient(0, 0, width * 0.62, 0);
    if (isDarkInk) {
      scrim.addColorStop(0, 'rgba(244, 246, 249, 0.9)');
      scrim.addColorStop(0.65, 'rgba(244, 246, 249, 0.45)');
      scrim.addColorStop(1, 'rgba(244, 246, 249, 0)');
    } else {
      scrim.addColorStop(0, 'rgba(8, 9, 11, 0.78)');
      scrim.addColorStop(0.65, 'rgba(8, 9, 11, 0.35)');
      scrim.addColorStop(1, 'rgba(8, 9, 11, 0)');
    }
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
  } else if (position === 'bottom-left' || position === 'bottom-center') {
    const scrim = ctx.createLinearGradient(0, height * 0.62, 0, height);
    if (isDarkInk) {
      scrim.addColorStop(0, 'rgba(244, 246, 249, 0)');
      scrim.addColorStop(0.45, 'rgba(244, 246, 249, 0.72)');
      scrim.addColorStop(0.85, 'rgba(244, 246, 249, 0.94)');
      scrim.addColorStop(1, 'rgba(244, 246, 249, 0.96)');
    } else {
      scrim.addColorStop(0, 'rgba(8, 9, 11, 0)');
      scrim.addColorStop(1, 'rgba(8, 9, 11, 0.76)');
    }
    ctx.fillStyle = scrim;
    ctx.fillRect(0, height * 0.6, width, height * 0.4);
  }

  let anchorX = padX;
  let anchorY = height - Math.round(height * 0.17) + riseOffset;
  let align: CanvasTextAlign = 'left';

  if (position === 'bottom-center') {
    anchorX = width / 2;
    anchorY = height - Math.round(height * 0.17) + riseOffset;
    align = 'center';
  } else if (position === 'center') {
    anchorX = width / 2;
    anchorY = height * 0.54 + riseOffset;
    align = 'center';
  } else if (position === 'left-third' || position === 'end-frame-left') {
    anchorX = padX;
    anchorY = height * 0.5 + riseOffset;
    align = 'left';
  }

  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';

  const drawText = headline.trim() || (showBrandMark ? project.brand.name : '');
  const drawSub = subline.trim() || (showBrandMark ? project.brand.productLine : '');
  const drawUrl = urlLine?.trim() || '';
  const accent = project.brand.accentHex || '#2563eb';
  const primaryInk = isDarkInk ? '#0f172a' : '#eceef2';
  const secondaryInk = isDarkInk ? '#475569' : 'rgba(236, 238, 242, 0.8)';

  // Optional brand logo image (or clean geometric accent bar when no logo asset is supplied)
  if (showBrandMark && brandLogoEl && brandLogoEl.naturalWidth > 0 && brandLogoEl.naturalHeight > 0) {
    const maxLogoSize = Math.round(baseUnit * 0.13 * clamp(scale, 0.7, 1.4));
    const ratio = brandLogoEl.naturalWidth / brandLogoEl.naturalHeight;
    const drawW = ratio >= 1 ? maxLogoSize : Math.round(maxLogoSize * ratio);
    const drawH = ratio >= 1 ? Math.round(maxLogoSize / ratio) : maxLogoSize;
    const logoX = align === 'center' ? anchorX - drawW / 2 : anchorX;
    const logoY = anchorY - titleSize * 1.15 - drawH;
    ctx.drawImage(brandLogoEl, logoX, logoY, drawW, drawH);
  } else if (showBrandMark) {
    ctx.fillStyle = accent;
    const ruleW = Math.round(baseUnit * 0.065);
    const ruleX = align === 'center' ? anchorX - ruleW / 2 : anchorX;
    const ruleY = anchorY - titleSize * 1.15;
    ctx.fillRect(ruleX, ruleY, ruleW, Math.max(2, Math.round(baseUnit * 0.004)));
  }

  if (drawText) {
    ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    ctx.fillStyle = primaryInk;
    ctx.letterSpacing = showBrandMark ? '-0.02em' : '-0.015em';
    const textY =
      position === 'center' || position === 'end-frame-left' || position === 'left-third'
        ? anchorY
        : drawSub
          ? anchorY - subSize * 1.45
          : anchorY;
    ctx.fillText(drawText, anchorX, textY, width * 0.84);
  }

  if (drawSub) {
    ctx.font = `500 ${subSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    ctx.fillStyle = secondaryInk;
    ctx.letterSpacing = '0em';
    const subY =
      position === 'center' || position === 'end-frame-left' || position === 'left-third'
        ? anchorY + subSize * 1.65
        : anchorY;
    ctx.fillText(drawSub, anchorX, subY, width * 0.84);
  }

  if (drawUrl) {
    ctx.font = `500 ${urlSize}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = isDarkInk ? accent : 'rgba(236, 238, 242, 0.9)';
    ctx.letterSpacing = '0.02em';
    const urlY = anchorY + subSize * 1.65 + urlSize * 1.85;
    ctx.fillText(drawUrl, anchorX, urlY, width * 0.84);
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

  const brandLogoEl = project.brand.logoDataUrl
    ? mediaCache.images.get(project.brand.logoDataUrl) ?? null
    : null;
  drawSceneOverlay(ctx, current.scene, project, localT, width, height, brandLogoEl);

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
  if (project.brand.logoDataUrl) {
    unique.set(project.brand.logoDataUrl, 'image');
  }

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

async function tryExportMp4WithWebCodecs(
  project: ProductionProject,
  cache: MediaElementCache,
  width: number,
  height: number,
  fps: number,
  totalDur: number,
  onProgress: (ratio: number, statusText: string) => void,
  signal: AbortSignal
): Promise<{ blob: Blob; mimeType: string; filename: string; durationSec: number } | null> {
  if (!isWebCodecsAvailable()) return null;

  const encW = width % 2 === 0 ? width : width - 1;
  const encH = height % 2 === 0 ? height : height - 1;
  const videoCodecCandidates = ['avc1.64002a', 'avc1.4d002a', 'avc1.42001f'];
  const bitrate = encW >= 1920 || encH >= 1920 ? 10_000_000 : 6_000_000;

  let chosenVideoCodec: string | null = null;
  for (const codec of videoCodecCandidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width: encW,
        height: encH,
        bitrate,
        framerate: fps,
      });
      if (support.supported) {
        chosenVideoCodec = codec;
        break;
      }
    } catch {
      // Try next H.264 profile
    }
  }
  if (!chosenVideoCodec) return null;

  // Check optional AAC audio encoding support
  const sampleRate = 48000;
  let audioSupported = false;
  if (typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined' && !project.settings.masterMuted) {
    try {
      const aSupport = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate,
        bitrate: 192_000,
      });
      audioSupported = Boolean(aSupport.supported);
    } catch {
      audioSupported = false;
    }
  }

  onProgress(0.06, 'Mixing audio track…');
  const mixedAudio = audioSupported ? await sharedAudioScheduler.renderOfflineMix(project, sampleRate) : null;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: encW, height: encH, frameRate: fps },
    audio: mixedAudio ? { codec: 'aac', numberOfChannels: 2, sampleRate } : undefined,
    fastStart: 'in-memory',
  });

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      throw err;
    },
  });

  videoEncoder.configure({
    codec: chosenVideoCodec,
    width: encW,
    height: encH,
    bitrate,
    framerate: fps,
  });

  let audioEncoder: AudioEncoder | null = null;
  if (mixedAudio) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        throw err;
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate,
      bitrate: 192_000,
    });
  }

  const canvas = document.createElement('canvas');
  canvas.width = encW;
  canvas.height = encH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize 2D export canvas.');

  const totalFrames = Math.max(1, Math.round(totalDur * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);

  for (let i = 0; i < totalFrames; i++) {
    if (signal.aborted) {
      videoEncoder.close();
      audioEncoder?.close();
      throw new Error('Export cancelled.');
    }

    const tSec = i / fps;
    renderFrameToCanvas(ctx, project, tSec, encW, encH, cache, false);

    const frame = new VideoFrame(canvas, {
      timestamp: i * frameDurationUs,
      duration: frameDurationUs,
    });
    videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close();

    // Yield periodically to keep browser UI responsive & drain encoder queue
    if (videoEncoder.encodeQueueSize > 8 || i % 10 === 0) {
      await new Promise((r) => window.setTimeout(r, 0));
    }

    onProgress(clamp(0.1 + (i / totalFrames) * 0.72, 0.1, 0.82), `Encoding frame ${i + 1} / ${totalFrames}`);
  }

  await videoEncoder.flush();
  videoEncoder.close();

  if (audioEncoder && mixedAudio) {
    onProgress(0.86, 'Encoding soundtrack…');
    const chunkSize = 4096;
    const ch0 = mixedAudio.getChannelData(0);
    const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
    const totalSamples = mixedAudio.length;
    for (let offset = 0; offset < totalSamples; offset += chunkSize) {
      const frames = Math.min(chunkSize, totalSamples - offset);
      const planar = new Float32Array(frames * 2);
      planar.set(ch0.subarray(offset, offset + frames), 0);
      planar.set(ch1.subarray(offset, offset + frames), frames);
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: frames,
        numberOfChannels: 2,
        timestamp: Math.round((offset / sampleRate) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }

  onProgress(0.96, 'Finalizing MP4…');
  muxer.finalize();

  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video';
  onProgress(1, 'Complete');
  return {
    blob: new Blob([target.buffer], { type: 'video/mp4' }),
    mimeType: 'video/mp4',
    filename: `${safeName}-${encW}x${encH}-${fps}fps.mp4`,
    durationSec: totalDur,
  };
}

export async function exportProjectVideo(
  project: ProductionProject,
  onProgress: (ratio: number, statusText: string) => void,
  signal: AbortSignal
): Promise<{ blob: Blob; mimeType: string; filename: string; durationSec: number }> {
  const { width, height } = parseResolution(project.settings.resolution, project.settings.aspectRatio);
  const fps = project.settings.frameRate;
  const totalDur = computeTotalDuration(project.scenes);

  onProgress(0.02, 'Preloading visual assets…');
  const cache = await preloadMediaForExport(project);

  // Prefer deterministic offline H.264/AAC MP4 export via WebCodecs + mp4-muxer
  try {
    const mp4 = await tryExportMp4WithWebCodecs(project, cache, width, height, fps, totalDur, onProgress, signal);
    if (mp4) return mp4;
  } catch (err) {
    if (signal.aborted) throw err;
    // Fall through gracefully to MediaRecorder if WebCodecs fails in this browser
  }

  const caps = detectExportCapabilities();
  if (typeof MediaRecorder === 'undefined' || !caps.supportedMimeTypes.length) {
    throw new Error('This browser does not support video export.');
  }
  const recorderMime = caps.supportedMimeTypes.find((m) => MediaRecorder.isTypeSupported(m));
  if (!recorderMime) {
    throw new Error('This browser does not support MediaRecorder video export.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize 2D export canvas.');

  const videoStream = canvas.captureStream(fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

  // Capture mixed Web Audio stream into the recording
  let destNode: MediaStreamAudioDestinationNode | null = null;
  if (typeof AudioContext !== 'undefined' && typeof MediaStreamAudioDestinationNode !== 'undefined' && !project.settings.masterMuted) {
    const audioCtx = sharedAudioScheduler.ensureContext();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    destNode = audioCtx.createMediaStreamDestination();
    tracks.push(...destNode.stream.getAudioTracks());
  }

  const combined = new MediaStream(tracks);
  const recorder = new MediaRecorder(combined, {
    mimeType: recorderMime,
    videoBitsPerSecond: width >= 1920 ? 8_000_000 : 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorderMime }));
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
  const ext = recorderMime.includes('mp4') ? 'mp4' : 'webm';
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video';
  onProgress(1, 'Complete');

  return {
    blob,
    mimeType: recorderMime,
    filename: `${safeName}-${width}x${height}-${fps}fps.${ext}`,
    durationSec: totalDur,
  };
}
