import type { ProductionProject } from '../types/studio';

/**
 * Blank studio project template.
 * Populate `scenes`, `brand`, `brief`, and `sfxCues` here when generating
 * a new production in the existing studio workspace.
 */
export function createDefaultProject(): ProductionProject {
  return {
    id: 'untitled-project',
    version: 1,
    name: 'Untitled Project',
    updatedAt: new Date('2026-12-23T00:00:00.000Z').toISOString(),
    settings: {
      aspectRatio: '16:9',
      resolution: '1920x1080',
      frameRate: 24,
      targetDurationSec: 30,
      masterGainDb: -1.5,
      masterMuted: false,
    },
    brand: {
      name: '',
      productLine: '',
      accentHex: '#d97724',
      palette: ['#0e0f11', '#1c1f24', '#8b939e', '#d97724', '#eceef2'],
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
      voice: 'Charon',
      style: '',
      gainDb: -1,
      muted: false,
      solo: false,
      duckingDb: -9,
    },
    musicTrack: {
      preset: 'minimal-pulse',
      title: 'Minimal Pulse',
      bpm: 80,
      gainDb: -12,
      fadeInSec: 1.0,
      fadeOutSec: 2.0,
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
