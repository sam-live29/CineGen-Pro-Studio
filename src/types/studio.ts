export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5';

export type FrameRate = 24 | 25 | 30 | 60;

export type CameraMove =
  | 'static'
  | 'push-in'
  | 'pull-out'
  | 'pan-left'
  | 'pan-right'
  | 'tilt-up'
  | 'tilt-down';

export type TransitionType =
  | 'cut'
  | 'cross-dissolve'
  | 'dip-black'
  | 'dip-white'
  | 'slide-left';

export type ColorGrade =
  | 'neutral-film'
  | 'noir-contrast'
  | 'warm-tungsten'
  | 'cool-slate'
  | 'desaturated-editorial';

export type OverlayPosition =
  | 'bottom-left'
  | 'bottom-center'
  | 'center'
  | 'left-third'
  | 'end-frame-left';

export type VoiceOption = 'Charon' | 'Kore' | 'Puck' | 'Fenrir' | 'Zephyr';

export type MusicPreset = 'minimal-pulse' | 'warm-strings' | 'ambient-slate' | 'tension-bed' | 'custom';

export type SfxKind = 'soft-tick' | 'whoosh' | 'low-impact' | 'chime' | 'shutter' | 'custom';

export interface SceneOverlay {
  headline: string;
  subline: string;
  urlLine?: string;
  position: OverlayPosition;
  scale: number; // 0.7 - 1.4
  showBrandMark: boolean;
  tone?: 'light' | 'dark'; // 'light' = white ink on dark frame, 'dark' = dark ink on clean light frame
  vignette?: boolean;
}

export interface SceneVoiceover {
  script: string;
  delivery: string;
  startOffsetSec: number; // offset inside scene
  audioUrl?: string; // data URL or blob URL or object URL reference
  audioBlobId?: string; // IndexedDB key for binary audio persistence
  actualDurationSec?: number; // real decoded audio duration when generated/uploaded
  waveform?: number[]; // normalized 0..1 peaks
  source: 'script-only' | 'tts' | 'uploaded';
}

export interface Scene {
  id: string;
  title: string;
  durationSec: number;
  mediaType: 'image' | 'video';
  mediaUrl: string; // public asset path, blob URL, or data URL
  mediaBlobId?: string; // IndexedDB key for uploaded media
  mediaName?: string;
  assetBroken?: boolean;
  cameraMove: CameraMove;
  moveIntensity: number; // 0.0 - 1.0
  framing: string; // e.g., "Anamorphic 35mm Wide"
  lighting: string; // e.g., "Warm directional tungsten rim"
  composition: string;
  visualNotes: string;
  colorGrade: ColorGrade;
  transitionIn: TransitionType;
  transitionDurationSec: number;
  overlay: SceneOverlay;
  voiceover: SceneVoiceover;
}

export interface SfxCue {
  id: string;
  label: string;
  kind: SfxKind;
  timeSec: number; // absolute timeline start time
  durationSec: number;
  gainDb: number; // -24 to +6
  sceneId?: string;
  audioUrl?: string;
  audioBlobId?: string;
}

export interface VoiceoverTrackConfig {
  voice: VoiceOption;
  style: string;
  gainDb: number; // -24 to +6
  muted: boolean;
  solo: boolean;
  duckingDb: number; // amount music ducks under VO (0 to -20)
}

export interface MusicTrackConfig {
  preset: MusicPreset;
  title: string;
  bpm: number;
  gainDb: number; // -30 to +6
  fadeInSec: number;
  fadeOutSec: number;
  muted: boolean;
  solo: boolean;
  audioUrl?: string;
  audioBlobId?: string;
  actualDurationSec?: number;
  waveform?: number[];
}

export interface SfxTrackConfig {
  gainDb: number;
  muted: boolean;
  solo: boolean;
}

export interface BrandIdentity {
  name: string;
  productLine: string;
  accentHex: string;
  palette: string[]; // hex swatches for visual continuity
  logoDataUrl?: string;
}

export interface ProductionBrief {
  objective: string;
  audience: string;
  visualStyle: string;
  musicDirection: string;
  soundDirection: string;
  transitionStrategy: string;
  endFrameNote: string;
}

export interface ProductionSettings {
  aspectRatio: AspectRatio;
  resolution: string; // e.g. "1920x1080"
  frameRate: FrameRate;
  targetDurationSec: number;
  masterGainDb: number;
  masterMuted: boolean;
}

export interface ProductionProject {
  id: string;
  version: number;
  name: string;
  updatedAt: string; // ISO string
  settings: ProductionSettings;
  brand: BrandIdentity;
  brief: ProductionBrief;
  scenes: Scene[];
  voTrack: VoiceoverTrackConfig;
  musicTrack: MusicTrackConfig;
  sfxTrack: SfxTrackConfig;
  sfxCues: SfxCue[];
}

export interface SceneRange {
  scene: Scene;
  index: number;
  startSec: number;
  endSec: number;
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning' | 'pass';
  category: 'Assets' | 'Duration' | 'Voiceover' | 'Audio' | 'Typography' | 'Continuity';
  sceneId?: string;
  message: string;
  detail: string;
}

export interface ExportCapabilities {
  mediaRecorderSupported: boolean;
  supportedMimeTypes: string[];
  preferredMimeType: string | null;
  containerLabel: string;
  audioCaptureSupported: boolean;
}

export interface VoFitResult {
  wordCount: number;
  estimatedSec: number;
  availableSec: number;
  wpm: number;
  status: 'ok' | 'tight' | 'overflow';
}
