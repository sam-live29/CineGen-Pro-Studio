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
    case 'pastel-airy':
      return 'contrast(0.98) brightness(1.04) saturate(0.88)';
    case 'golden-hour':
      return 'contrast(1.05) brightness(1.02) sepia(0.18) saturate(1.18)';
    case 'cyber-teal':
      return 'contrast(1.14) brightness(0.95) saturate(1.22) hue-rotate(-14deg)';
    case 'monochrome-film':
      return 'grayscale(1) contrast(1.18) brightness(0.97)';
    case 'vivid-social':
      return 'contrast(1.1) brightness(1.02) saturate(1.24)';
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
  // Silky cubic-cosine blend eliminates micro-jerk at start/end of camera moves
  const sine = 0.5 - Math.cos(progress * Math.PI) * 0.5;
  const cubic = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
  const eased = sine * 0.6 + cubic * 0.4;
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
    case 'zoom-drift':
      scale = 1 + 0.16 * intensity * eased;
      panX = (eased - 0.5) * 0.035 * intensity;
      panY = (0.5 - eased) * 0.02 * intensity;
      break;
    case 'ken-burns-tl':
      scale = 1 + 0.15 * intensity * eased;
      panX = (0.5 - eased) * 0.045 * intensity;
      panY = (0.5 - eased) * 0.035 * intensity;
      break;
    case 'ken-burns-br':
      scale = 1 + 0.15 * intensity * (1 - eased);
      panX = (eased - 0.5) * 0.045 * intensity;
      panY = (eased - 0.5) * 0.035 * intensity;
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

  if (scene.colorGrade !== 'neutral-film') {
    ctx.filter = getGradeFilter(scene.colorGrade);
  }
  ctx.drawImage(mediaEl, x, y, drawW, drawH);
  if (scene.colorGrade !== 'neutral-film') {
    ctx.filter = 'none';
  }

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

export function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (lines.length + 1 < maxLines) {
      lines.push(current);
      current = word;
    } else {
      current = `${current} ${word}`;
    }
  }
  if (current) lines.push(current);
  return lines;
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
  const { headline, subline, eyebrow, urlLine, position, scale, showBrandMark, tone, animation = 'fade-rise' } = scene.overlay;
  if (!headline.trim() && !subline.trim() && !(eyebrow && eyebrow.trim()) && !(urlLine && urlLine.trim()) && !showBrandMark) return;

  const isHardOpen = scene.transitionIn === 'cut';
  const fadeIn = isHardOpen ? 1 : clamp(localTimeSec / 0.35, 0, 1);
  const fadeOut = clamp((scene.durationSec - localTimeSec) / 0.3, 0, 1);
  const opacity = Math.min(fadeIn, fadeOut);
  if (opacity <= 0.01) return;

  const isDarkInk = tone === 'dark';
  const animProgress = isHardOpen ? 1 : clamp(localTimeSec / 0.48, 0, 1);
  const animEased = 1 - Math.pow(1 - animProgress, 3);
  const baseUnit = Math.min(width, height);
  const riseOffset = animation === 'fade-rise' ? (1 - animEased) * baseUnit * 0.028 : 0;
  const slideOffsetX = animation === 'slide-left' ? (1 - animEased) * baseUnit * 0.045 : 0;
  const popScale = animation === 'pop-scale' ? 0.9 + 0.1 * animEased : 1;

  const padX = Math.round(width * 0.075);
  const titleSize = Math.round(baseUnit * (showBrandMark ? 0.08 : 0.056) * clamp(scale, 0.7, 1.4));
  const subSize = Math.round(baseUnit * (showBrandMark ? 0.036 : 0.024) * clamp(scale, 0.7, 1.4));
  const eyebrowSize = Math.round(baseUnit * 0.017 * clamp(scale, 0.7, 1.4));
  const urlSize = Math.round(baseUnit * 0.027 * clamp(scale, 0.7, 1.4));

  ctx.save();
  ctx.globalAlpha = opacity;
  if (animation === 'blur-in' && animProgress < 1) {
    ctx.filter = `blur(${((1 - animEased) * 6).toFixed(1)}px)`;
  }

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
  const drawEyebrow = eyebrow?.trim().toUpperCase() || '';
  const drawUrl = urlLine?.trim() || '';
  const accent = project.brand.accentHex || '#2563eb';
  const primaryInk = isDarkInk ? '#0f172a' : '#eceef2';
  const secondaryInk = isDarkInk ? '#475569' : 'rgba(236, 238, 242, 0.8)';

  // Apply pop-scale, slide-left, or clipped type-reveal animation cleanly around anchor
  ctx.save();
  if (popScale !== 1) {
    ctx.translate(anchorX, anchorY);
    ctx.scale(popScale, popScale);
    ctx.translate(-anchorX, -anchorY);
  }
  if (slideOffsetX !== 0) {
    ctx.translate(slideOffsetX, 0);
  }
  if (animation === 'type-reveal' && animProgress < 1) {
    ctx.beginPath();
    ctx.rect(0, 0, width * animEased, height);
    ctx.clip();
  }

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

  const textY =
    position === 'center' || position === 'end-frame-left' || position === 'left-third'
      ? anchorY
      : drawSub
        ? anchorY - subSize * 1.45
        : anchorY;

  const maxTextWidth = width * 0.84;

  if (drawEyebrow) {
    ctx.font = `600 ${eyebrowSize}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = isDarkInk ? accent : 'rgba(236, 238, 242, 0.84)';
    ctx.letterSpacing = '0.16em';
    ctx.fillText(drawEyebrow, anchorX, textY - titleSize * 1.08, maxTextWidth);
  }

  let headlineBottomY = textY;
  if (drawText) {
    ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    ctx.fillStyle = primaryInk;
    ctx.letterSpacing = showBrandMark ? '-0.022em' : '-0.018em';
    if (!isDarkInk) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = Math.max(4, Math.round(baseUnit * 0.012));
      ctx.shadowOffsetY = Math.max(1, Math.round(baseUnit * 0.002));
    }
    const lines = wrapCanvasLines(ctx, drawText, maxTextWidth, 2);
    const lineHeight = titleSize * 1.12;
    const startY = lines.length > 1 ? textY - lineHeight * (lines.length - 1) * 0.85 : textY;
    lines.forEach((line, idx) => {
      ctx.fillText(line, anchorX, startY + idx * lineHeight);
    });
    headlineBottomY = startY + (lines.length - 1) * lineHeight;
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  if (drawSub) {
    ctx.font = `500 ${subSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    ctx.fillStyle = secondaryInk;
    ctx.letterSpacing = '0em';
    const subY =
      position === 'center' || position === 'end-frame-left' || position === 'left-third'
        ? headlineBottomY + subSize * 1.65
        : anchorY;
    const subLines = wrapCanvasLines(ctx, drawSub, maxTextWidth, 2);
    const subLineHeight = subSize * 1.28;
    subLines.forEach((line, idx) => {
      ctx.fillText(line, anchorX, subY + idx * subLineHeight);
    });
  }

  if (drawUrl) {
    ctx.font = `500 ${urlSize}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = isDarkInk ? accent : 'rgba(236, 238, 242, 0.92)';
    ctx.letterSpacing = '0.02em';
    const urlY = headlineBottomY + subSize * 1.65 + urlSize * 1.85;
    ctx.fillText(drawUrl, anchorX, urlY, maxTextWidth);
  }

  ctx.restore();
  ctx.filter = 'none';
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
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#0a0b0d';
  ctx.fillRect(0, 0, width, height);

  const ranges = computeSceneRanges(project.scenes);
  const current = findSceneAtTime(ranges, timeSec);
  if (!current) return;

  const localT = clamp(timeSec - current.startSec, 0, current.scene.durationSec);
  const transDur = current.scene.transitionIn === 'cut' ? 0 : Math.min(current.scene.transitionDurationSec, current.scene.durationSec * 0.45);
  const prevRange = current.index > 0 ? ranges[current.index - 1] : null;
  const prevLocalT = prevRange ? Math.max(0, prevRange.scene.durationSec - Math.max(0, transDur - localT) * 0.35) : 0;

  const getMedia = (scene: Scene) =>
    scene.mediaType === 'video'
      ? mediaCache.videos.get(scene.mediaUrl) ?? null
      : mediaCache.images.get(scene.mediaUrl) ?? null;

  if (transDur > 0 && localT < transDur) {
    const t = clamp(localT / transDur, 0, 1);
    const eased = 0.5 - Math.cos(t * Math.PI) * 0.5;
    if (current.scene.transitionIn === 'cross-dissolve' && prevRange) {
      drawSceneMedia(ctx, prevRange.scene, getMedia(prevRange.scene), prevLocalT, width, height, 1 - eased);
      drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, eased);
    } else if (current.scene.transitionIn === 'slide-left' && prevRange) {
      drawSceneMedia(ctx, prevRange.scene, getMedia(prevRange.scene), prevLocalT, width, height, 1, -width * eased);
      drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, 1, width * (1 - eased));
    } else if (current.scene.transitionIn === 'slide-right' && prevRange) {
      drawSceneMedia(ctx, prevRange.scene, getMedia(prevRange.scene), prevLocalT, width, height, 1, width * eased);
      drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, 1, -width * (1 - eased));
    } else if (current.scene.transitionIn === 'slide-up' && prevRange) {
      drawSceneMedia(ctx, prevRange.scene, getMedia(prevRange.scene), prevLocalT, width, height, 1);
      ctx.save();
      ctx.translate(0, height * (1 - eased));
      drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, 1);
      ctx.restore();
    } else if (current.scene.transitionIn === 'zoom-cut' && prevRange) {
      drawSceneMedia(ctx, prevRange.scene, getMedia(prevRange.scene), prevLocalT, width, height, 1 - eased);
      ctx.save();
      const s = 1.12 - 0.12 * eased;
      ctx.translate(width / 2, height / 2);
      ctx.scale(s, s);
      ctx.translate(-width / 2, -height / 2);
      drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, eased);
      ctx.restore();
    } else if (current.scene.transitionIn === 'iris-fade' && prevRange) {
      drawSceneMedia(ctx, prevRange.scene, getMedia(prevRange.scene), prevLocalT, width, height, 1);
      ctx.save();
      const maxR = Math.hypot(width, height) * 0.55;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, Math.max(1, maxR * eased), 0, Math.PI * 2);
      ctx.clip();
      drawSceneMedia(ctx, current.scene, getMedia(current.scene), localT, width, height, 1);
      ctx.restore();
    } else if (current.scene.transitionIn === 'dip-black') {
      if (t < 0.5 && prevRange) {
        drawSceneMedia(ctx, prevRange.scene, getMedia(prevRange.scene), prevLocalT, width, height, 1 - t * 2);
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

  // Optional subtle cinematic finishing passes defined by style pack
  const finish = project.settings.filmFinish;
  if (finish?.warmBloom && finish.warmBloom > 0) {
    const bloom = ctx.createRadialGradient(width * 0.72, height * 0.22, 0, width * 0.72, height * 0.22, Math.max(width, height) * 0.65);
    bloom.addColorStop(0, `rgba(255, 218, 165, ${clamp(finish.warmBloom, 0, 0.3)})`);
    bloom.addColorStop(1, 'rgba(255, 218, 165, 0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, width, height);
  }

  if (finish?.grain && finish.grain > 0) {
    const alpha = clamp(finish.grain, 0, 0.35);
    const frameSeed = Math.floor(timeSec * project.settings.frameRate);
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${(alpha * 0.28).toFixed(3)})`;
    const dots = Math.min(260, Math.round((width * height) / 4800));
    for (let i = 0; i < dots; i++) {
      const rx = ((Math.sin(i * 12.9898 + frameSeed * 78.233) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 93.9898 + frameSeed * 19.131) * 28461.1234) % 1 + 1) % 1;
      ctx.fillRect(rx * width, ry * height, 1.5, 1.5);
    }
    ctx.restore();
  }

  if (finish?.letterbox && finish.letterbox > 0) {
    const barH = Math.round(height * clamp(finish.letterbox, 0.04, 0.14));
    ctx.fillStyle = '#050506';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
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

async function waitForEncoderQueue(
  encoder: { encodeQueueSize: number; addEventListener?: (type: string, listener: () => void, options?: { once?: boolean }) => void },
  maxQueue: number,
  getError: () => Error | null,
  signal: AbortSignal
): Promise<void> {
  while (encoder.encodeQueueSize > maxQueue) {
    if (signal.aborted) throw new Error('Export cancelled.');
    const err = getError();
    if (err) throw err;
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(done, 25);
      if (typeof encoder.addEventListener === 'function') {
        encoder.addEventListener('dequeue', done, { once: true });
      }
    });
  }
  const err = getError();
  if (err) throw err;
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
  // Prefer Main/High/Baseline levels that support full 1080×1920 / 1920×1080 across QuickTime, iOS, Windows & social platforms.
  // Note: avc1.42001f (Level 3.1) is too small for 1080p and causes encode failures or unplayable files.
  const isHighRes = encW * encH > 1280 * 720;
  const videoCodecCandidates = isHighRes
    ? ['avc1.4d002a', 'avc1.64002a', 'avc1.420028', 'avc1.4d0028']
    : ['avc1.4d001f', 'avc1.64001f', 'avc1.42001f'];
  const bitrate = isHighRes ? 8_500_000 : 5_000_000;

  let chosenVideoConfig: VideoEncoderConfig | null = null;
  for (const codec of videoCodecCandidates) {
    const candidate: VideoEncoderConfig = {
      codec,
      width: encW,
      height: encH,
      bitrate,
      framerate: fps,
      latencyMode: 'quality',
      hardwareAcceleration: 'no-preference',
      avc: { format: 'avc' },
    };
    try {
      const support = await VideoEncoder.isConfigSupported(candidate);
      if (support.supported) {
        chosenVideoConfig = support.config ?? candidate;
        break;
      }
    } catch {
      // Try next H.264 profile/level
    }
  }
  if (!chosenVideoConfig) return null;

  // Check optional AAC-LC audio encoding support (192kbps stereo for crystal-clear speech)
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
  let mixedAudio: AudioBuffer | null = null;
  if (audioSupported) {
    try {
      mixedAudio = await sharedAudioScheduler.renderOfflineMix(project, sampleRate);
    } catch {
      mixedAudio = null;
    }
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: encW, height: encH, frameRate: fps },
    audio: mixedAudio ? { codec: 'aac', numberOfChannels: 2, sampleRate } : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let videoError: Error | null = null;
  let audioError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        if (chunk.byteLength > 0) muxer.addVideoChunk(chunk, meta);
      } catch (err) {
        videoError = err instanceof Error ? err : new Error(String(err));
      }
    },
    error: (err) => {
      // Never throw inside encoder callback — capture safely to avoid uncaught crashes or hanging flush().
      videoError = err instanceof Error ? err : new Error(String(err));
    },
  });

  let audioEncoder: AudioEncoder | null = null;
  if (mixedAudio) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        try {
          if (chunk.byteLength > 0) muxer.addAudioChunk(chunk, meta);
        } catch (err) {
          audioError = err instanceof Error ? err : new Error(String(err));
        }
      },
      error: (err) => {
        audioError = err instanceof Error ? err : new Error(String(err));
      },
    });
  }

  try {
    videoEncoder.configure({
      ...chosenVideoConfig,
      avc: { format: 'avc' },
    });

    if (audioEncoder && mixedAudio) {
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
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Unable to initialize 2D export canvas.');

    const totalFrames = Math.max(1, Math.round(totalDur * fps));

    for (let i = 0; i < totalFrames; i++) {
      if (signal.aborted) throw new Error('Export cancelled.');
      if (videoError) throw videoError;

      // Real queue backpressure prevents 1080×1920 VideoFrames from piling up and OOM-crashing the tab.
      await waitForEncoderQueue(videoEncoder, 3, () => videoError, signal);

      const tSec = i / fps;
      renderFrameToCanvas(ctx, project, tSec, encW, encH, cache, false);

      const timestamp = Math.round((i * 1_000_000) / fps);
      const duration = Math.round(((i + 1) * 1_000_000) / fps) - timestamp;
      const frame = new VideoFrame(canvas, { timestamp, duration });
      try {
        videoEncoder.encode(frame, { keyFrame: i % Math.max(1, fps) === 0 });
      } finally {
        frame.close();
      }

      if (i % 4 === 0) {
        await new Promise((r) => window.setTimeout(r, 0));
      }

      onProgress(clamp(0.1 + (i / totalFrames) * 0.72, 0.1, 0.82), `Encoding frame ${i + 1} / ${totalFrames}`);
    }

    if (videoError) throw videoError;
    await videoEncoder.flush();
    if (videoError) throw videoError;

    if (audioEncoder && mixedAudio) {
      onProgress(0.86, 'Encoding soundtrack…');
      // 1024 samples matches native AAC-LC frame boundaries for universal external player compatibility.
      const chunkSize = 1024;
      const ch0 = mixedAudio.getChannelData(0);
      const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
      const totalSamples = mixedAudio.length;
      for (let offset = 0; offset < totalSamples; offset += chunkSize) {
        if (signal.aborted) throw new Error('Export cancelled.');
        if (audioError) throw audioError;

        await waitForEncoderQueue(audioEncoder, 6, () => audioError, signal);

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
        try {
          audioEncoder.encode(audioData);
        } finally {
          audioData.close();
        }
      }
      if (audioError) throw audioError;
      await audioEncoder.flush();
      if (audioError) throw audioError;
    }

    onProgress(0.96, 'Finalizing MP4…');
    muxer.finalize();

    const buffer = target.buffer;
    if (!buffer || buffer.byteLength < 1024) {
      throw new Error('Encoded MP4 buffer was empty.');
    }

    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video';
    onProgress(1, 'Complete');
    return {
      blob: new Blob([buffer], { type: 'video/mp4' }),
      mimeType: 'video/mp4',
      filename: `${safeName}-${encW}x${encH}-${fps}fps.mp4`,
      durationSec: totalDur,
    };
  } finally {
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      // Ignore already closed encoder
    }
    try {
      if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {
      // Ignore already closed encoder
    }
  }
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
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Unable to initialize 2D export canvas.');

  const videoStream = canvas.captureStream(fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

  // Capture mixed Web Audio stream into the recording
  let destNode: MediaStreamAudioDestinationNode | null = null;
  if (typeof AudioContext !== 'undefined' && typeof MediaStreamAudioDestinationNode !== 'undefined' && !project.settings.masterMuted) {
    try {
      const audioCtx = sharedAudioScheduler.ensureContext();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      destNode = audioCtx.createMediaStreamDestination();
      tracks.push(...destNode.stream.getAudioTracks());
    } catch {
      destNode = null;
    }
  }

  const combined = new MediaStream(tracks);
  const recorder = new MediaRecorder(combined, {
    mimeType: recorderMime,
    videoBitsPerSecond: width >= 1920 || height >= 1920 ? 5_000_000 : 3_500_000,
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

  recorder.start(250);
  const startWall = performance.now();

  try {
    await new Promise<void>((resolve, reject) => {
      const tick = () => {
        if (signal.aborted) {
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
  } finally {
    sharedAudioScheduler.stop();
    if (recorder.state !== 'inactive') recorder.stop();
    videoStream.getTracks().forEach((t) => t.stop());
    destNode?.stream.getTracks().forEach((t) => t.stop());
    destNode?.disconnect();
  }

  onProgress(0.98, 'Finalizing container…');
  const blob = await donePromise;
  if (!blob || blob.size < 1024) {
    throw new Error('Exported video file was empty.');
  }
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
