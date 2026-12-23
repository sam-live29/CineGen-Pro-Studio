import type { ProductionProject } from '../types/studio';

/**
 * Clean, empty video generation ground — zero sample video bundled by default.
 *
 * Audio defaults to speech-only: voiceover narration is enabled while optional
 * background music and SFX tracks start muted with no cues so playback and
 * export never introduce unwanted ticks, clicks, or pinch sounds.
 *
 * When a user asks to generate a video through chat:
 * 1. Generate cohesive visual assets into src/assets/images/
 * 2. Synthesize clean, trimmed TTS WAV narration clips into src/assets/audio/
 *    via POST /api/generate-voiceover (returns de-clicked PCM WAV + durationSec)
 * 3. Populate this project object without altering the minimal player UI.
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
      masterGainDb: -1.0,
      masterMuted: false,
      filmFinish: {
        grain: 0,
        letterbox: 0,
        warmBloom: 0,
      },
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
      musicDirection: 'None by default (speech-only). Enable only when requested.',
      soundDirection: 'Clean speech-only output with zero unwanted ticks, clicks, or background noise.',
      transitionStrategy: '',
      endFrameNote: '',
    },
    scenes: [],
    voTrack: {
      voice: 'Kore',
      style: 'Warm, clear, natural narrator — calm, balanced, never shouty or harsh',
      gainDb: 0,
      muted: false,
      solo: false,
      duckingDb: -12,
    },
    musicTrack: {
      preset: 'minimal-pulse',
      title: 'Background Music (Optional)',
      bpm: 100,
      gainDb: -14,
      fadeInSec: 0.4,
      fadeOutSec: 1.0,
      muted: true,
      solo: false,
    },
    sfxTrack: {
      gainDb: -8,
      muted: true,
      solo: false,
    },
    sfxCues: [],
  };
}
