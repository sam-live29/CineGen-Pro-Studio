import type {
  CameraMove,
  ColorGrade,
  FilmFinish,
  MusicPreset,
  ProductionProject,
  SfxKind,
  TextAnimation,
  TransitionType,
  VideoStyleId,
  VoiceOption,
} from '../types/studio';

export interface VideoStylePack {
  id: VideoStyleId;
  label: string;
  summary: string;
  tone: 'light' | 'dark'; // overlay ink polarity ('dark' ink on light bg, 'light' ink on dark bg)
  vignette: boolean;
  colorGrade: ColorGrade;
  defaultCameraMoves: CameraMove[];
  defaultTransition: TransitionType;
  transitionDurationSec: number;
  textAnimation: TextAnimation;
  accentHex: string;
  palette: string[];
  musicPreset: MusicPreset;
  musicBpm: number;
  voice: VoiceOption;
  voiceStyle: string;
  sfxAccent: SfxKind;
  filmFinish: FilmFinish;
  promptDirection: string;
  keywords: string[];
}

export const VIDEO_STYLES: Record<VideoStyleId, VideoStylePack> = {
  'clean-saas': {
    id: 'clean-saas',
    label: 'Clean SaaS / App Launch',
    summary: 'Bright porcelain studio minimalism with crisp cobalt accents, floating glass UI cards, and airy daylight.',
    tone: 'dark',
    vignette: false,
    colorGrade: 'neutral-film',
    defaultCameraMoves: ['push-in', 'pan-right', 'pull-out', 'static'],
    defaultTransition: 'cross-dissolve',
    transitionDurationSec: 0.45,
    textAnimation: 'fade-rise',
    accentHex: '#2563eb',
    palette: ['#f6f8fb', '#e2e8f0', '#475569', '#2563eb', '#0f172a'],
    musicPreset: 'minimal-pulse',
    musicBpm: 108,
    voice: 'Kore',
    voiceStyle: 'Warm, crisp, modern tech narrator',
    sfxAccent: 'soft-tick',
    filmFinish: { grain: 0, letterbox: 0, warmBloom: 0 },
    promptDirection: 'Bright porcelain studio backdrop (#f4f6f9), crisp glass UI cards, diffused cool daylight, clean negative space, zero clutter.',
    keywords: ['saas', 'app', 'software', 'startup', 'clean', 'modern', 'minimal', 'product'],
  },
  'apple-minimal': {
    id: 'apple-minimal',
    label: 'Hardware / Keynotes Minimal',
    summary: 'Sculptural matte studio photography, controlled rim highlights, ultra-smooth optical push-ins, and confident brevity.',
    tone: 'light',
    vignette: true,
    colorGrade: 'cool-slate',
    defaultCameraMoves: ['push-in', 'zoom-drift', 'pull-out', 'static'],
    defaultTransition: 'dip-black',
    transitionDurationSec: 0.5,
    textAnimation: 'blur-in',
    accentHex: '#e5e7eb',
    palette: ['#0a0b0d', '#1c1f26', '#64748b', '#cbd5e1', '#f8fafc'],
    musicPreset: 'ambient-slate',
    musicBpm: 84,
    voice: 'Charon',
    voiceStyle: 'Poised, calm, authoritative product narrator',
    sfxAccent: 'low-impact',
    filmFinish: { grain: 0.03, letterbox: 0, warmBloom: 0 },
    promptDirection: 'Matte dark charcoal cyclorama, single sculpted rim light, macro industrial design details, extreme restraint and symmetry.',
    keywords: ['apple', 'hardware', 'device', 'keynote', 'sleek', 'premium', 'industrial'],
  },
  'luxury-noir': {
    id: 'luxury-noir',
    label: 'Luxury Noir Cinema',
    summary: 'Deep obsidian shadows, brushed gold accents, widescreen letterbox bars, slow dramatic drift, and warm bass hits.',
    tone: 'light',
    vignette: true,
    colorGrade: 'noir-contrast',
    defaultCameraMoves: ['zoom-drift', 'pan-left', 'pull-out', 'static'],
    defaultTransition: 'dip-black',
    transitionDurationSec: 0.65,
    textAnimation: 'fade-rise',
    accentHex: '#c8a96a',
    palette: ['#070708', '#171512', '#4a4338', '#c8a96a', '#f2ede4'],
    musicPreset: 'warm-strings',
    musicBpm: 72,
    voice: 'Charon',
    voiceStyle: 'Low, composed, luxury film voiceover',
    sfxAccent: 'bass-drop',
    filmFinish: { grain: 0.07, letterbox: 0.09, warmBloom: 0.08 },
    promptDirection: 'Anamorphic 50mm lens, rich shadow falloff, specular metallic edge light, timeless quiet luxury mood, restrained copy.',
    keywords: ['luxury', 'watch', 'perfume', 'noir', 'black', 'gold', 'fashion', 'exclusive'],
  },
  'editorial-warm': {
    id: 'editorial-warm',
    label: 'Editorial 35mm Warm',
    summary: 'Tactile film grain, warm tungsten glow, muted earthy palette, human storytelling, and unhurried pacing.',
    tone: 'light',
    vignette: true,
    colorGrade: 'warm-tungsten',
    defaultCameraMoves: ['ken-burns-tl', 'pan-right', 'pull-out', 'static'],
    defaultTransition: 'cross-dissolve',
    transitionDurationSec: 0.6,
    textAnimation: 'fade-rise',
    accentHex: '#d97742',
    palette: ['#1c1815', '#3b3029', '#8c725e', '#d97742', '#f7f1e8'],
    musicPreset: 'lo-fi-warm',
    musicBpm: 82,
    voice: 'Zephyr',
    voiceStyle: 'Warm, intimate, grounded documentary voice',
    sfxAccent: 'shutter',
    filmFinish: { grain: 0.09, letterbox: 0, warmBloom: 0.14 },
    promptDirection: 'Shot on Kodak Portra 35mm film, warm window daylight, natural skin tones, soft halation, authentic lived-in atmosphere.',
    keywords: ['editorial', 'documentary', 'film', 'story', 'founder', 'warm', 'craft', 'brand story'],
  },
  'kinetic-bold': {
    id: 'kinetic-bold',
    label: 'Kinetic Social Punch',
    summary: 'Fast rhythmic cuts, snappy slide/pop typography, vivid color contrast, and upbeat momentum for social feeds.',
    tone: 'light',
    vignette: false,
    colorGrade: 'vivid-social',
    defaultCameraMoves: ['push-in', 'pan-left', 'pan-right', 'zoom-drift'],
    defaultTransition: 'slide-left',
    transitionDurationSec: 0.28,
    textAnimation: 'pop-scale',
    accentHex: '#f97316',
    palette: ['#0f172a', '#1e293b', '#f97316', '#facc15', '#ffffff'],
    musicPreset: 'bright-synth',
    musicBpm: 124,
    voice: 'Puck',
    voiceStyle: 'Energetic, upbeat, crisp social creator read',
    sfxAccent: 'pop-click',
    filmFinish: { grain: 0, letterbox: 0, warmBloom: 0 },
    promptDirection: 'High-contrast vibrant framing, bold dynamic angles, crisp subject separation, punchy energy engineered for 1–2s hook retention.',
    keywords: ['kinetic', 'bold', 'energetic', 'viral', 'fast', 'hype', 'promo', 'reel', 'tiktok'],
  },
  'cyber-neon': {
    id: 'cyber-neon',
    label: 'Futuristic Tech / Gaming',
    summary: 'Cool slate and electric teal accents, crisp zoom transitions, driving synth pulse, and precision optics.',
    tone: 'light',
    vignette: true,
    colorGrade: 'cyber-teal',
    defaultCameraMoves: ['push-in', 'zoom-drift', 'tilt-up', 'ken-burns-br'],
    defaultTransition: 'zoom-cut',
    transitionDurationSec: 0.35,
    textAnimation: 'type-reveal',
    accentHex: '#22d3ee',
    palette: ['#060b12', '#0f1c2e', '#0891b2', '#22d3ee', '#ecfeff'],
    musicPreset: 'tension-bed',
    musicBpm: 118,
    voice: 'Fenrir',
    voiceStyle: 'Sharp, confident, futuristic narrator',
    sfxAccent: 'riser',
    filmFinish: { grain: 0.04, letterbox: 0.06, warmBloom: 0.05 },
    promptDirection: 'Deep midnight blue studio, crisp cyan edge lighting, subtle holographic glass depth, sharp mechanical precision.',
    keywords: ['cyber', 'neon', 'ai', 'gaming', 'futuristic', 'tech', 'crypto', 'sci-fi'],
  },
  'organic-cafe': {
    id: 'organic-cafe',
    label: 'Bright Lifestyle & Food',
    summary: 'Sunlit natural morning light, pastel warmth, soft cross-dissolves, and inviting cozy texture.',
    tone: 'dark',
    vignette: false,
    colorGrade: 'golden-hour',
    defaultCameraMoves: ['ken-burns-br', 'pan-left', 'push-in', 'static'],
    defaultTransition: 'iris-fade',
    transitionDurationSec: 0.55,
    textAnimation: 'fade-rise',
    accentHex: '#15803d',
    palette: ['#faf6f0', '#e7dfd3', '#8b7765', '#15803d', '#241e19'],
    musicPreset: 'lo-fi-warm',
    musicBpm: 94,
    voice: 'Zephyr',
    voiceStyle: 'Friendly, relaxed, warm everyday voice',
    sfxAccent: 'bell-ping',
    filmFinish: { grain: 0.04, letterbox: 0, warmBloom: 0.16 },
    promptDirection: 'Soft golden morning sunlight, natural linen and ceramic textures, shallow depth of field, appetizing organic color balance.',
    keywords: ['cafe', 'coffee', 'food', 'bakery', 'skincare', 'wellness', 'lifestyle', 'organic', 'restaurant'],
  },
  'fintech-trust': {
    id: 'fintech-trust',
    label: 'Corporate & Fintech Clarity',
    summary: 'Disciplined slate & emerald trust palette, steady measured motion, clear type hierarchy, and calm authority.',
    tone: 'dark',
    vignette: false,
    colorGrade: 'pastel-airy',
    defaultCameraMoves: ['push-in', 'pan-right', 'pull-out', 'static'],
    defaultTransition: 'slide-right',
    transitionDurationSec: 0.4,
    textAnimation: 'slide-left',
    accentHex: '#059669',
    palette: ['#f8fafc', '#e2e8f0', '#059669', '#0f172a', '#334155'],
    musicPreset: 'corporate-lift',
    musicBpm: 102,
    voice: 'Kore',
    voiceStyle: 'Clear, assured, trustworthy enterprise narrator',
    sfxAccent: 'soft-tick',
    filmFinish: { grain: 0, letterbox: 0, warmBloom: 0 },
    promptDirection: 'Architectural daylight office and clean data-inspired cards, balanced symmetry, crisp emerald & charcoal brand restraint.',
    keywords: ['fintech', 'finance', 'bank', 'b2b', 'enterprise', 'corporate', 'insurance', 'saas'],
  },
  'creator-vlog': {
    id: 'creator-vlog',
    label: 'Creator Story & UGC',
    summary: 'Fast lively rhythm, punchy slide-up transitions, crisp readable hooks, and authentic conversational narration.',
    tone: 'light',
    vignette: false,
    colorGrade: 'vivid-social',
    defaultCameraMoves: ['push-in', 'ken-burns-tl', 'pan-right', 'pull-out'],
    defaultTransition: 'slide-up',
    transitionDurationSec: 0.3,
    textAnimation: 'pop-scale',
    accentHex: '#ec4899',
    palette: ['#111827', '#374151', '#ec4899', '#38bdf8', '#f9fafb'],
    musicPreset: 'bright-synth',
    musicBpm: 116,
    voice: 'Puck',
    voiceStyle: 'Conversational, bright, authentic friend-to-friend tone',
    sfxAccent: 'pop-click',
    filmFinish: { grain: 0.02, letterbox: 0, warmBloom: 0.04 },
    promptDirection: 'Natural handheld energy, authentic bright spaces, close expressive framing, quick relatable cuts.',
    keywords: ['creator', 'vlog', 'ugc', 'podcast', 'influencer', 'personal brand', 'youtube'],
  },
  'fashion-lookbook': {
    id: 'fashion-lookbook',
    label: 'Monochrome Fashion Lookbook',
    summary: 'High-contrast black-and-white cinema frames, subtle film grain, widescreen matte bars, and deliberate slow drift.',
    tone: 'light',
    vignette: true,
    colorGrade: 'monochrome-film',
    defaultCameraMoves: ['pull-out', 'pan-left', 'zoom-drift', 'static'],
    defaultTransition: 'dip-white',
    transitionDurationSec: 0.55,
    textAnimation: 'blur-in',
    accentHex: '#f5f5f5',
    palette: ['#09090b', '#27272a', '#71717a', '#d4d4d8', '#fafafa'],
    musicPreset: 'warm-strings',
    musicBpm: 76,
    voice: 'Zephyr',
    voiceStyle: 'Minimal, artistic, understated voice',
    sfxAccent: 'shutter',
    filmFinish: { grain: 0.11, letterbox: 0.1, warmBloom: 0 },
    promptDirection: 'Timeless black-and-white 35mm photography, crisp architectural shadows, graceful silhouette movement, gallery-grade negative space.',
    keywords: ['lookbook', 'monochrome', 'black and white', 'bw', 'gallery', 'art', 'studio', 'minimal'],
  },
  'event-teaser': {
    id: 'event-teaser',
    label: 'Event / Launch Trailer',
    summary: 'Dramatic risers, bass drops, flash-white transitions, cinema letterbox bars, and escalating tempo.',
    tone: 'light',
    vignette: true,
    colorGrade: 'noir-contrast',
    defaultCameraMoves: ['push-in', 'zoom-drift', 'tilt-up', 'static'],
    defaultTransition: 'zoom-cut',
    transitionDurationSec: 0.32,
    textAnimation: 'type-reveal',
    accentHex: '#ef4444',
    palette: ['#08090c', '#18181b', '#ef4444', '#f8fafc', '#a1a1aa'],
    musicPreset: 'cinematic-boom',
    musicBpm: 112,
    voice: 'Fenrir',
    voiceStyle: 'Commanding, intense, trailer-paced narrator',
    sfxAccent: 'riser',
    filmFinish: { grain: 0.06, letterbox: 0.08, warmBloom: 0 },
    promptDirection: 'High-drama theatrical lighting, bold silhouette reveals, volumetric atmospheric haze, escalating visual scale.',
    keywords: ['trailer', 'teaser', 'event', 'conference', 'launch', 'countdown', 'announcement', 'movie'],
  },
  'explainer-calm': {
    id: 'explainer-calm',
    label: 'Calm Educational Explainer',
    summary: 'High-legibility clean light framing, gentle linear motion, steady pacing, and crystal-clear narration.',
    tone: 'dark',
    vignette: false,
    colorGrade: 'pastel-airy',
    defaultCameraMoves: ['push-in', 'pan-left', 'pan-right', 'static'],
    defaultTransition: 'cross-dissolve',
    transitionDurationSec: 0.45,
    textAnimation: 'slide-left',
    accentHex: '#4f46e5',
    palette: ['#f5f7ff', '#e0e7ff', '#4f46e5', '#334155', '#0f172a'],
    musicPreset: 'corporate-lift',
    musicBpm: 96,
    voice: 'Kore',
    voiceStyle: 'Friendly, articulate, unhurried teacher tone',
    sfxAccent: 'bell-ping',
    filmFinish: { grain: 0, letterbox: 0, warmBloom: 0 },
    promptDirection: 'Clean editorial diagram-inspired compositions, soft pastel paper surfaces, generous reading space, clear focal hierarchy.',
    keywords: ['explainer', 'tutorial', 'course', 'education', 'demo', 'walkthrough', 'how to', 'guide'],
  },
};

export function listVideoStyles(): VideoStylePack[] {
  return Object.values(VIDEO_STYLES);
}

const FORMAT_KEYWORDS = new Set(['reel', 'tiktok', 'youtube', 'promo', 'app', 'studio']);

export function resolveStyleByKeyword(query: string): VideoStylePack {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return VIDEO_STYLES['clean-saas'];

  const packs = Object.values(VIDEO_STYLES);
  const direct = packs.find((pack) => pack.id === normalized);
  if (direct) return direct;

  let bestPack: VideoStylePack = VIDEO_STYLES['clean-saas'];
  let bestScore = 0;

  for (const pack of packs) {
    let score = 0;
    for (const kw of pack.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (regex.test(normalized)) {
        const phraseBonus = kw.includes(' ') ? 1.5 : 1;
        const weight = FORMAT_KEYWORDS.has(kw) ? 0.5 : phraseBonus;
        score += weight;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestPack = pack;
    }
  }

  return bestPack;
}

export function applyVideoStyleToProject(
  project: ProductionProject,
  styleId: VideoStyleId
): ProductionProject {
  const style = VIDEO_STYLES[styleId];
  return {
    ...project,
    settings: {
      ...project.settings,
      styleId: style.id,
      filmFinish: { ...style.filmFinish },
    },
    brand: {
      ...project.brand,
      accentHex: project.brand.accentHex || style.accentHex,
      palette: project.brand.palette.length > 0 ? project.brand.palette : [...style.palette],
    },
    voTrack: {
      ...project.voTrack,
      voice: style.voice,
      style: style.voiceStyle,
    },
    musicTrack: {
      ...project.musicTrack,
      preset: style.musicPreset,
      bpm: style.musicBpm,
      title: `${style.label} Bed`,
    },
    scenes: project.scenes.map((scene, idx) => ({
      ...scene,
      colorGrade: style.colorGrade,
      cameraMove: style.defaultCameraMoves[idx % style.defaultCameraMoves.length],
      transitionIn: idx === 0 ? 'cut' : style.defaultTransition,
      transitionDurationSec: idx === 0 ? 0 : style.transitionDurationSec,
      overlay: {
        ...scene.overlay,
        tone: style.tone,
        vignette: style.vignette,
        animation: style.textAnimation,
      },
    })),
  };
}
