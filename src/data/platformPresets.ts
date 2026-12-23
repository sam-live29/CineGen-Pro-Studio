import type {
  AspectRatio,
  FrameRate,
  PlatformPresetId,
  ProductionProject,
} from '../types/studio';

export interface PlatformPreset {
  id: PlatformPresetId;
  label: string;
  aspectRatio: AspectRatio;
  resolution: string;
  frameRate: FrameRate;
  recommendedDurationSec: number;
  maxRecommendedHeadlineWords: number;
  safeZoneNote: string;
  keywords: string[];
}

export const PLATFORM_PRESETS: Record<PlatformPresetId, PlatformPreset> = {
  'instagram-reels': {
    id: 'instagram-reels',
    label: 'Instagram Reels',
    aspectRatio: '9:16',
    resolution: '1080x1920',
    frameRate: 30,
    recommendedDurationSec: 15,
    maxRecommendedHeadlineWords: 6,
    safeZoneNote: 'Keep primary text between 18% and 72% height to clear profile header and bottom captions/audio UI.',
    keywords: ['instagram', 'reel', 'reels', 'ig', 'story', 'stories'],
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    aspectRatio: '9:16',
    resolution: '1080x1920',
    frameRate: 30,
    recommendedDurationSec: 15,
    maxRecommendedHeadlineWords: 6,
    safeZoneNote: 'Keep text clear of the right-hand action icons (right 18%) and bottom caption area (bottom 24%).',
    keywords: ['tiktok', 'tt', 'vertical'],
  },
  'youtube-shorts': {
    id: 'youtube-shorts',
    label: 'YouTube Shorts',
    aspectRatio: '9:16',
    resolution: '1080x1920',
    frameRate: 30,
    recommendedDurationSec: 30,
    maxRecommendedHeadlineWords: 7,
    safeZoneNote: 'Keep key visuals and text centered inside the middle 60% vertically.',
    keywords: ['shorts', 'yt shorts', 'youtube short'],
  },
  'instagram-feed-portrait': {
    id: 'instagram-feed-portrait',
    label: 'Instagram / Feed Portrait (4:5)',
    aspectRatio: '4:5',
    resolution: '1080x1350',
    frameRate: 30,
    recommendedDurationSec: 15,
    maxRecommendedHeadlineWords: 7,
    safeZoneNote: 'Maximizes vertical screen presence in mobile feeds while leaving clean outer 8% margins.',
    keywords: ['portrait', '4:5', 'feed post', 'carousel'],
  },
  'instagram-feed-square': {
    id: 'instagram-feed-square',
    label: 'Square Social Feed (1:1)',
    aspectRatio: '1:1',
    resolution: '1080x1080',
    frameRate: 30,
    recommendedDurationSec: 15,
    maxRecommendedHeadlineWords: 6,
    safeZoneNote: 'Keep subject centered and maintain 10% title-safe padding on all sides.',
    keywords: ['square', '1:1', 'meta', 'facebook'],
  },
  'youtube-landscape': {
    id: 'youtube-landscape',
    label: 'YouTube / Widescreen Ad (16:9)',
    aspectRatio: '16:9',
    resolution: '1920x1080',
    frameRate: 30,
    recommendedDurationSec: 30,
    maxRecommendedHeadlineWords: 9,
    safeZoneNote: 'Use standard 10% outer title-safe margins; bottom captions stay above browser player controls.',
    keywords: ['youtube', 'yt', 'widescreen', 'landscape', '16:9', 'ad', 'commercial'],
  },
  'website-hero': {
    id: 'website-hero',
    label: 'Website Hero Loop (16:9 · 60fps)',
    aspectRatio: '16:9',
    resolution: '1920x1080',
    frameRate: 60,
    recommendedDurationSec: 12,
    maxRecommendedHeadlineWords: 6,
    safeZoneNote: 'Prefer clean optical motion and seamless looping composition with minimal text.',
    keywords: ['website', 'web', 'hero', 'landing page', 'embed', 'loop'],
  },
  'linkedin-promo': {
    id: 'linkedin-promo',
    label: 'LinkedIn Feed Promo (4:5)',
    aspectRatio: '4:5',
    resolution: '1080x1350',
    frameRate: 30,
    recommendedDurationSec: 20,
    maxRecommendedHeadlineWords: 8,
    safeZoneNote: 'Design the first 2 seconds to read clearly on mute with crisp on-screen headline text.',
    keywords: ['linkedin', 'b2b', 'saas', 'founder', 'launch post'],
  },
};

export function resolvePlatformByKeyword(query: string): PlatformPreset {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return PLATFORM_PRESETS['youtube-landscape'];
  for (const preset of Object.values(PLATFORM_PRESETS)) {
    if (preset.id === normalized) return preset;
    if (preset.keywords.some((kw) => normalized.includes(kw))) {
      return preset;
    }
  }
  return PLATFORM_PRESETS['youtube-landscape'];
}

export function applyPlatformPresetToProject(
  project: ProductionProject,
  platformId: PlatformPresetId
): ProductionProject {
  const preset = PLATFORM_PRESETS[platformId];
  return {
    ...project,
    settings: {
      ...project.settings,
      aspectRatio: preset.aspectRatio,
      resolution: preset.resolution,
      frameRate: preset.frameRate,
      targetDurationSec: project.settings.targetDurationSec > 0
        ? project.settings.targetDurationSec
        : preset.recommendedDurationSec,
      platformId: preset.id,
    },
  };
}
