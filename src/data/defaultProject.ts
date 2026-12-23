import type { ProductionProject } from '../types/studio';

/**
 * Empty video generation ground.
 *
 * When a user asks to create a video via Google AI Studio chat:
 * 1. Ask for any screenshot/logo/website reference, target platform/aspect ratio
 *    (e.g. 9:16 for Instagram/TikTok/Shorts, 16:9 for YouTube/web, 1:1 or 4:5 for feed),
 *    duration, visual mood, and voiceover preference.
 * 2. Generate cohesive visual assets into src/assets/images/ and optional TTS voiceover
 *    WAV clips into src/assets/audio/ (see AGENTS.md for the full workflow).
 * 3. Populate this returned project object without modifying the simple browser player UI.
 */
export function createDefaultProject(): ProductionProject {
  return {
    id: 'empty-stage',
    version: 1,
    name: 'Untitled Video',
    updatedAt: new Date('2026-12-23T00:00:00.000Z').toISOString(),
    settings: {
      aspectRatio: '16:9',
      resolution: '1920x1080',
      frameRate: 30,
      targetDurationSec: 0,
      masterGainDb: -1.5,
      masterMuted: false,
    },
    brand: {
      name: '',
      productLine: '',
      accentHex: '#2563eb',
      palette: [],
    },
    brief: {
      objective: '',
      audience: '',
      visualStyle: '',
      musicDirection: '',
      soundDirection: '',
      transitionStrategy: '',
      endFrameNote: '',
    },
    scenes: [],
    voTrack: {
      voice: 'Kore',
      style: 'Clear, natural narrator',
      gainDb: 0,
      muted: false,
      solo: false,
      duckingDb: -9,
    },
    musicTrack: {
      preset: 'minimal-pulse',
      title: 'Clean Pulse',
      bpm: 108,
      gainDb: -11,
      fadeInSec: 0.35,
      fadeOutSec: 1.1,
      muted: false,
      solo: false,
    },
    sfxTrack: {
      gainDb: -4,
      muted: false,
      solo: false,
    },
    sfxCues: [],
  };
}
