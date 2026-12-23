import React, { useRef, useState } from 'react';
import {
  Upload,
  Volume2,
  Plus,
  Trash2,
  Play,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Wand2,
} from 'lucide-react';
import type {
  AspectRatio,
  CameraMove,
  ColorGrade,
  FrameRate,
  MusicPreset,
  OverlayPosition,
  ProductionProject,
  Scene,
  SfxCue,
  SfxKind,
  VoiceOption,
} from '../types/studio';
import {
  RESOLUTION_PRESETS,
  evaluateVoiceoverFit,
} from '../utils/timecode';

export type InspectorTab = 'scene' | 'audio' | 'project' | 'brief';

interface InspectorPanelProps {
  project: ProductionProject;
  selectedScene: Scene | null;
  selectedSfxId: string | null;
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  onUpdateScene: (sceneId: string, updater: (scene: Scene) => Scene) => void;
  onUploadSceneMedia: (sceneId: string, file: File) => void;
  onUploadSceneVo: (sceneId: string, file: File) => void;
  onSynthesizeSceneVo: (sceneId: string) => Promise<void>;
  onReviseScene: (sceneId: string, instruction: string) => Promise<string>;
  onUpdateVoTrack: (patch: Partial<ProductionProject['voTrack']>) => void;
  onUpdateMusicTrack: (patch: Partial<ProductionProject['musicTrack']>) => void;
  onUploadMusicFile: (file: File) => void;
  onUpdateSfxTrack: (patch: Partial<ProductionProject['sfxTrack']>) => void;
  onAddSfxCue: () => void;
  onUpdateSfxCue: (cueId: string, patch: Partial<SfxCue>) => void;
  onDeleteSfxCue: (cueId: string) => void;
  onAuditionSfx: (cue: SfxCue) => void;
  onUpdateSettings: (patch: Partial<ProductionProject['settings']>) => void;
  onUpdateBrand: (patch: Partial<ProductionProject['brand']>) => void;
  onUpdateBrief: (patch: Partial<ProductionProject['brief']>) => void;
  onUploadBrandLogo: (file: File) => void;
  onOpenBriefModal: () => void;
  voBusySceneId: string | null;
}

const inputCls =
  'w-full bg-[#0e0f11] border border-[#2c313a] focus:border-[#d97724] text-[#eceef2] text-[11px] px-2 py-1.5 rounded-sm outline-none transition-colors';
const labelCls = 'block text-[10px] font-medium text-[#8b939e] mb-1';
const sectionCls = 'py-3 border-b border-[#22262d] space-y-2.5';

export function InspectorPanel({
  project,
  selectedScene,
  selectedSfxId,
  activeTab,
  onChangeTab,
  onUpdateScene,
  onUploadSceneMedia,
  onUploadSceneVo,
  onSynthesizeSceneVo,
  onReviseScene,
  onUpdateVoTrack,
  onUpdateMusicTrack,
  onUploadMusicFile,
  onUpdateSfxTrack,
  onAddSfxCue,
  onUpdateSfxCue,
  onDeleteSfxCue,
  onAuditionSfx,
  onUpdateSettings,
  onUpdateBrand,
  onUpdateBrief,
  onUploadBrandLogo,
  onOpenBriefModal,
  voBusySceneId,
}: InspectorPanelProps) {
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const voFileRef = useRef<HTMLInputElement>(null);
  const musicFileRef = useRef<HTMLInputElement>(null);
  const logoFileRef = useRef<HTMLInputElement>(null);

  const [reviseInput, setReviseInput] = useState('');
  const [reviseBusy, setReviseBusy] = useState(false);
  const [reviseFeedback, setReviseFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const selectedIndex = selectedScene
    ? project.scenes.findIndex((s) => s.id === selectedScene.id)
    : -1;
  const voFit = selectedScene ? evaluateVoiceoverFit(selectedScene) : null;

  const isVertical = project.settings.aspectRatio === '9:16';
  const maxHeadline = isVertical ? 22 : 34;
  const maxSubline = isVertical ? 42 : 68;

  const handleReviseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedScene || !reviseInput.trim()) return;
    setReviseBusy(true);
    setReviseFeedback(null);
    try {
      const summary = await onReviseScene(selectedScene.id, reviseInput.trim());
      setReviseFeedback({ kind: 'ok', text: summary });
      setReviseInput('');
    } catch (err) {
      setReviseFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Revision failed.',
      });
    } finally {
      setReviseBusy(false);
    }
  };

  return (
    <aside
      aria-label="Production settings and inspector"
      className="flex flex-col h-full bg-[#15171a] lg:border-l border-[#272b32] min-h-0"
    >
      {/* Inspector Tab Bar */}
      <div className="h-9 shrink-0 flex items-center border-b border-[#272b32] px-1.5 gap-0.5">
        {(['scene', 'audio', 'project', 'brief'] as InspectorTab[]).map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onChangeTab(tab)}
              className={`flex-1 h-7 text-[11px] font-medium rounded-sm capitalize transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#23272e] text-[#eceef2] border border-[#323844]'
                  : 'text-[#8b939e] hover:text-[#eceef2] border border-transparent'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto px-3 pb-6 min-h-0">
        {activeTab === 'scene' && selectedScene && (
          <div>
            {/* Scene identity + targeted revision */}
            <div className={sectionCls}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#eceef2]">
                  Scene {String(selectedIndex + 1).padStart(2, '0')}
                </span>
                <span className="text-[10px] font-mono tabular-nums text-[#707885]">
                  {selectedScene.durationSec.toFixed(1)}s · {selectedScene.mediaType}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className={labelCls} htmlFor="scene-title">
                    Title
                  </label>
                  <input
                    id="scene-title"
                    type="text"
                    value={selectedScene.title}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({ ...s, title: e.target.value }))
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="scene-duration">
                    Duration (s)
                  </label>
                  <input
                    id="scene-duration"
                    type="number"
                    min={1}
                    max={60}
                    step={0.5}
                    value={selectedScene.durationSec}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val)) {
                        onUpdateScene(selectedScene.id, (s) => ({
                          ...s,
                          durationSec: Math.max(1, Math.min(60, val)),
                        }));
                      }
                    }}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
              </div>

              {/* Media Upload / Replace */}
              <div>
                <span className={labelCls}>Visual Asset</span>
                <div className="flex items-center gap-2">
                  <input
                    ref={mediaInputRef}
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadSceneMedia(selectedScene.id, f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => mediaInputRef.current?.click()}
                    className="flex-1 h-7 flex items-center justify-center gap-1.5 bg-[#1c1f24] hover:bg-[#262b33] border border-[#2c313a] text-[11px] text-[#eceef2] rounded-sm transition-colors"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Replace Image / Video</span>
                  </button>
                </div>
                {selectedScene.mediaName && (
                  <p className="text-[10px] font-mono text-[#707885] truncate mt-1">
                    {selectedScene.mediaName}
                  </p>
                )}
              </div>
            </div>

            {/* Camera, Framing, Grade & Transition */}
            <div className={sectionCls}>
              <h3 className="text-[11px] font-medium text-[#c7cdd6]">Cinematography & Cut</h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls} htmlFor="scene-camera">
                    Camera Move
                  </label>
                  <select
                    id="scene-camera"
                    value={selectedScene.cameraMove}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        cameraMove: e.target.value as CameraMove,
                      }))
                    }
                    className={inputCls}
                  >
                    <option value="static">Static Locked</option>
                    <option value="push-in">Push In</option>
                    <option value="pull-out">Pull Out</option>
                    <option value="pan-left">Pan Left</option>
                    <option value="pan-right">Pan Right</option>
                    <option value="tilt-up">Tilt Up</option>
                    <option value="tilt-down">Tilt Down</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="scene-grade">
                    Color Grade
                  </label>
                  <select
                    id="scene-grade"
                    value={selectedScene.colorGrade}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        colorGrade: e.target.value as ColorGrade,
                      }))
                    }
                    className={inputCls}
                  >
                    <option value="neutral-film">Neutral Film</option>
                    <option value="noir-contrast">Noir Contrast</option>
                    <option value="warm-tungsten">Warm Tungsten</option>
                    <option value="cool-slate">Cool Slate</option>
                    <option value="desaturated-editorial">Muted Editorial</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] text-[#8b939e] mb-1">
                  <label htmlFor="scene-intensity">Move Intensity</label>
                  <span className="font-mono tabular-nums">
                    {Math.round(selectedScene.moveIntensity * 100)}%
                  </span>
                </div>
                <input
                  id="scene-intensity"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedScene.moveIntensity}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({
                      ...s,
                      moveIntensity: Number(e.target.value),
                    }))
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls} htmlFor="scene-trans">
                    Transition In
                  </label>
                  <select
                    id="scene-trans"
                    value={selectedScene.transitionIn}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        transitionIn: e.target.value as Scene['transitionIn'],
                      }))
                    }
                    className={inputCls}
                  >
                    <option value="cut">Hard Cut</option>
                    <option value="cross-dissolve">Cross Dissolve</option>
                    <option value="dip-black">Dip to Black</option>
                    <option value="dip-white">Dip to White</option>
                    <option value="slide-left">Slide Left</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="scene-trans-dur">
                    Trans. Dur (s)
                  </label>
                  <input
                    id="scene-trans-dur"
                    type="number"
                    min={0}
                    max={2.5}
                    step={0.1}
                    disabled={selectedScene.transitionIn === 'cut'}
                    value={selectedScene.transitionDurationSec}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        transitionDurationSec: Math.max(0, Math.min(2.5, Number(e.target.value) || 0)),
                      }))
                    }
                    className={`${inputCls} font-mono tabular-nums disabled:opacity-40`}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls} htmlFor="scene-framing">
                  Framing & Lens
                </label>
                <input
                  id="scene-framing"
                  type="text"
                  value={selectedScene.framing}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({ ...s, framing: e.target.value }))
                  }
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls} htmlFor="scene-lighting">
                  Lighting Direction
                </label>
                <textarea
                  id="scene-lighting"
                  rows={2}
                  value={selectedScene.lighting}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({ ...s, lighting: e.target.value }))
                  }
                  className={`${inputCls} resize-none leading-snug`}
                />
              </div>
            </div>

            {/* Scene Voiceover */}
            <div className={sectionCls}>
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-medium text-[#c7cdd6]">Voiceover Narration</h3>
                {voFit && voFit.wordCount > 0 && (
                  <span
                    className={`text-[10px] font-mono tabular-nums flex items-center gap-1 ${
                      voFit.status === 'overflow'
                        ? 'text-[#f87171]'
                        : voFit.status === 'tight'
                          ? 'text-[#f59e0b]'
                          : 'text-[#4ade80]'
                    }`}
                  >
                    {voFit.status === 'overflow' ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : voFit.status === 'ok' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : null}
                    {voFit.estimatedSec.toFixed(1)}s / {voFit.availableSec.toFixed(1)}s
                  </span>
                )}
              </div>

              <textarea
                aria-label="Scene voiceover script"
                rows={3}
                value={selectedScene.voiceover.script}
                onChange={(e) =>
                  onUpdateScene(selectedScene.id, (s) => ({
                    ...s,
                    voiceover: {
                      ...s.voiceover,
                      script: e.target.value,
                      audioUrl: undefined,
                      actualDurationSec: undefined,
                      source: 'script-only',
                    },
                  }))
                }
                placeholder="Write concise narration matching scene duration…"
                className={`${inputCls} resize-none leading-relaxed`}
              />

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className={labelCls} htmlFor="vo-delivery">
                    Delivery Direction
                  </label>
                  <input
                    id="vo-delivery"
                    type="text"
                    value={selectedScene.voiceover.delivery}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        voiceover: { ...s.voiceover, delivery: e.target.value },
                      }))
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="vo-offset">
                    Offset (s)
                  </label>
                  <input
                    id="vo-offset"
                    type="number"
                    min={0}
                    max={Math.max(0, selectedScene.durationSec - 0.5)}
                    step={0.1}
                    value={selectedScene.voiceover.startOffsetSec}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        voiceover: {
                          ...s.voiceover,
                          startOffsetSec: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={
                    !selectedScene.voiceover.script.trim() || voBusySceneId === selectedScene.id
                  }
                  onClick={() => onSynthesizeSceneVo(selectedScene.id)}
                  className="flex-1 h-7 flex items-center justify-center gap-1.5 bg-[#23272e] hover:bg-[#2d333d] border border-[#363c46] text-[11px] font-medium text-[#eceef2] rounded-sm disabled:opacity-40 transition-colors"
                >
                  {voBusySceneId === selectedScene.id ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Volume2 className="w-3 h-3" />
                  )}
                  <span>
                    {selectedScene.voiceover.source === 'tts' ? 'Regenerate VO' : 'Synthesize VO'}
                  </span>
                </button>
                <input
                  ref={voFileRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadSceneVo(selectedScene.id, f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => voFileRef.current?.click()}
                  title="Upload recorded narration file"
                  className="h-7 px-2.5 flex items-center gap-1 bg-[#1c1f24] hover:bg-[#262b33] border border-[#2c313a] text-[11px] text-[#c7cdd6] rounded-sm"
                >
                  <Upload className="w-3 h-3" />
                </button>
              </div>
              {selectedScene.voiceover.source !== 'script-only' && (
                <p className="text-[10px] font-mono text-[#4ade80]">
                  Audio attached ({selectedScene.voiceover.source === 'tts' ? 'synthesized WAV' : 'uploaded file'}
                  {selectedScene.voiceover.actualDurationSec
                    ? ` · ${selectedScene.voiceover.actualDurationSec.toFixed(2)}s`
                    : ''}
                  )
                </p>
              )}
            </div>

            {/* On-Screen Title / Brand End Frame */}
            <div className={sectionCls}>
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-medium text-[#c7cdd6]">Overlay & Title</h3>
                <label className="flex items-center gap-1.5 text-[10px] text-[#a3aab5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedScene.overlay.showBrandMark}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        overlay: { ...s.overlay, showBrandMark: e.target.checked },
                      }))
                    }
                    className="accent-[#d97724]"
                  />
                  Brand lockup
                </label>
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-[#8b939e] mb-1">
                  <label htmlFor="overlay-hl">Headline</label>
                  <span
                    className={`font-mono tabular-nums ${
                      selectedScene.overlay.headline.length > maxHeadline ? 'text-[#f59e0b]' : ''
                    }`}
                  >
                    {selectedScene.overlay.headline.length}/{maxHeadline}
                  </span>
                </div>
                <input
                  id="overlay-hl"
                  type="text"
                  value={selectedScene.overlay.headline}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({
                      ...s,
                      overlay: { ...s.overlay, headline: e.target.value },
                    }))
                  }
                  placeholder="Optional title"
                  className={inputCls}
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-[#8b939e] mb-1">
                  <label htmlFor="overlay-sub">Subline</label>
                  <span
                    className={`font-mono tabular-nums ${
                      selectedScene.overlay.subline.length > maxSubline ? 'text-[#f59e0b]' : ''
                    }`}
                  >
                    {selectedScene.overlay.subline.length}/{maxSubline}
                  </span>
                </div>
                <input
                  id="overlay-sub"
                  type="text"
                  value={selectedScene.overlay.subline}
                  onChange={(e) =>
                    onUpdateScene(selectedScene.id, (s) => ({
                      ...s,
                      overlay: { ...s.overlay, subline: e.target.value },
                    }))
                  }
                  placeholder="Optional supporting line"
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls} htmlFor="overlay-pos">
                    Position
                  </label>
                  <select
                    id="overlay-pos"
                    value={selectedScene.overlay.position}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        overlay: { ...s.overlay, position: e.target.value as OverlayPosition },
                      }))
                    }
                    className={inputCls}
                  >
                    <option value="bottom-left">Bottom Left</option>
                    <option value="bottom-center">Bottom Center</option>
                    <option value="center">Center</option>
                    <option value="left-third">Left Third</option>
                    <option value="end-frame-left">End Frame Left</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="overlay-scale">
                    Scale ({selectedScene.overlay.scale.toFixed(2)}×)
                  </label>
                  <input
                    id="overlay-scale"
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.05}
                    value={selectedScene.overlay.scale}
                    onChange={(e) =>
                      onUpdateScene(selectedScene.id, (s) => ({
                        ...s,
                        overlay: { ...s.overlay, scale: Number(e.target.value) },
                      }))
                    }
                    className="studio-slider w-full mt-2"
                  />
                </div>
              </div>
            </div>

            {/* Surgical Single-Scene Revision */}
            <form onSubmit={handleReviseSubmit} className="pt-3 space-y-2">
              <label className="block text-[11px] font-medium text-[#c7cdd6]" htmlFor="scene-revise">
                Targeted Scene Revision
              </label>
              <textarea
                id="scene-revise"
                rows={2}
                value={reviseInput}
                onChange={(e) => setReviseInput(e.target.value)}
                placeholder="e.g. Make camera push-in slower, shorten VO, switch grade to cool slate"
                className={`${inputCls} resize-none`}
              />
              <button
                type="submit"
                disabled={reviseBusy || !reviseInput.trim()}
                className="w-full h-7 flex items-center justify-center gap-1.5 bg-[#1c1f24] hover:bg-[#2a2f38] border border-[#363c46] text-[11px] font-medium text-[#eceef2] rounded-sm disabled:opacity-40 transition-colors"
              >
                {reviseBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Wand2 className="w-3 h-3" />
                )}
                <span>Apply Revision to Scene {String(selectedIndex + 1).padStart(2, '0')}</span>
              </button>
              {reviseFeedback && (
                <p
                  className={`text-[10px] leading-snug ${
                    reviseFeedback.kind === 'ok' ? 'text-[#4ade80]' : 'text-[#f87171]'
                  }`}
                >
                  {reviseFeedback.text}
                </p>
              )}
            </form>
          </div>
        )}

        {activeTab === 'audio' && (
          <div>
            {/* Voiceover Track */}
            <div className={sectionCls}>
              <h3 className="text-[11px] font-semibold text-[#eceef2]">A1 · Voiceover Track</h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls} htmlFor="vo-voice">
                    Voice
                  </label>
                  <select
                    id="vo-voice"
                    value={project.voTrack.voice}
                    onChange={(e) => onUpdateVoTrack({ voice: e.target.value as VoiceOption })}
                    className={inputCls}
                  >
                    <option value="Charon">Charon (Deep)</option>
                    <option value="Kore">Kore (Clear)</option>
                    <option value="Puck">Puck (Bright)</option>
                    <option value="Fenrir">Fenrir (Warm)</option>
                    <option value="Zephyr">Zephyr (Soft)</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="vo-gain">
                    Gain ({project.voTrack.gainDb.toFixed(1)} dB)
                  </label>
                  <input
                    id="vo-gain"
                    type="range"
                    min={-24}
                    max={6}
                    step={0.5}
                    value={project.voTrack.gainDb}
                    onChange={(e) => onUpdateVoTrack({ gainDb: Number(e.target.value) })}
                    className="studio-slider w-full mt-2"
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-[#8b939e] mb-1">
                  <label htmlFor="vo-duck">Music Auto-Duck Under VO</label>
                  <span className="font-mono tabular-nums">{project.voTrack.duckingDb} dB</span>
                </div>
                <input
                  id="vo-duck"
                  type="range"
                  min={-20}
                  max={0}
                  step={1}
                  value={project.voTrack.duckingDb}
                  onChange={(e) => onUpdateVoTrack({ duckingDb: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="vo-style">
                  Global Direction
                </label>
                <input
                  id="vo-style"
                  type="text"
                  value={project.voTrack.style}
                  onChange={(e) => onUpdateVoTrack({ style: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>

            {/* Music Bed Track */}
            <div className={sectionCls}>
              <h3 className="text-[11px] font-semibold text-[#eceef2]">A2 · Music Track</h3>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className={labelCls} htmlFor="music-preset">
                    Bed Preset
                  </label>
                  <select
                    id="music-preset"
                    value={project.musicTrack.preset}
                    onChange={(e) => {
                      const preset = e.target.value as MusicPreset;
                      const names: Record<MusicPreset, string> = {
                        'minimal-pulse': 'Nocturnal Pulse (Synthesized Bed)',
                        'warm-strings': 'Warm Felt Pad (Synthesized Bed)',
                        'ambient-slate': 'Ambient Slate Drone (Synthesized Bed)',
                        'tension-bed': 'Restrained Tension (Synthesized Bed)',
                        custom: project.musicTrack.title,
                      };
                      onUpdateMusicTrack({
                        preset,
                        title: preset === 'custom' ? project.musicTrack.title : names[preset],
                        audioUrl: preset === 'custom' ? project.musicTrack.audioUrl : undefined,
                      });
                    }}
                    className={inputCls}
                  >
                    <option value="minimal-pulse">Minimal Pulse</option>
                    <option value="warm-strings">Warm Strings Pad</option>
                    <option value="ambient-slate">Ambient Slate</option>
                    <option value="tension-bed">Tension Bed</option>
                    {project.musicTrack.audioUrl && <option value="custom">Custom File</option>}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="music-bpm">
                    BPM
                  </label>
                  <input
                    id="music-bpm"
                    type="number"
                    min={45}
                    max={160}
                    value={project.musicTrack.bpm}
                    onChange={(e) => onUpdateMusicTrack({ bpm: Number(e.target.value) || 78 })}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10px] text-[#8b939e] mb-1">
                  <label htmlFor="music-gain">Music Gain</label>
                  <span className="font-mono tabular-nums">{project.musicTrack.gainDb.toFixed(1)} dB</span>
                </div>
                <input
                  id="music-gain"
                  type="range"
                  min={-30}
                  max={3}
                  step={0.5}
                  value={project.musicTrack.gainDb}
                  onChange={(e) => onUpdateMusicTrack({ gainDb: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls} htmlFor="music-fade-in">
                    Fade In (s)
                  </label>
                  <input
                    id="music-fade-in"
                    type="number"
                    min={0}
                    max={10}
                    step={0.2}
                    value={project.musicTrack.fadeInSec}
                    onChange={(e) =>
                      onUpdateMusicTrack({ fadeInSec: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="music-fade-out">
                    Fade Out (s)
                  </label>
                  <input
                    id="music-fade-out"
                    type="number"
                    min={0}
                    max={10}
                    step={0.2}
                    value={project.musicTrack.fadeOutSec}
                    onChange={(e) =>
                      onUpdateMusicTrack({ fadeOutSec: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <input
                ref={musicFileRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadMusicFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => musicFileRef.current?.click()}
                className="w-full h-7 flex items-center justify-center gap-1.5 bg-[#1c1f24] hover:bg-[#262b33] border border-[#2c313a] text-[11px] text-[#eceef2] rounded-sm"
              >
                <Upload className="w-3 h-3" />
                <span>Upload Music Audio File</span>
              </button>
            </div>

            {/* SFX Track */}
            <div className="py-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-[#eceef2]">A3 · Sound Effects</h3>
                <button
                  type="button"
                  onClick={onAddSfxCue}
                  className="h-6 px-2 flex items-center gap-1 text-[10px] bg-[#1c1f24] hover:bg-[#262b33] border border-[#2c313a] text-[#eceef2] rounded-sm"
                >
                  <Plus className="w-3 h-3" />
                  Add Cue
                </button>
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-[#8b939e] mb-1">
                  <label htmlFor="sfx-gain">Track Gain</label>
                  <span className="font-mono tabular-nums">{project.sfxTrack.gainDb.toFixed(1)} dB</span>
                </div>
                <input
                  id="sfx-gain"
                  type="range"
                  min={-24}
                  max={6}
                  step={0.5}
                  value={project.sfxTrack.gainDb}
                  onChange={(e) => onUpdateSfxTrack({ gainDb: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-2">
                {project.sfxCues.map((cue) => {
                  const isSel = cue.id === selectedSfxId;
                  return (
                    <div
                      key={cue.id}
                      className={`p-2 rounded-sm border space-y-1.5 ${
                        isSel ? 'bg-[#1f2228] border-[#d97724]' : 'bg-[#111316] border-[#272b32]'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          aria-label="SFX cue label"
                          value={cue.label}
                          onChange={(e) => onUpdateSfxCue(cue.id, { label: e.target.value })}
                          className="flex-1 bg-transparent text-[11px] font-medium text-[#eceef2] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => onAuditionSfx(cue)}
                          aria-label={`Audition ${cue.label}`}
                          className="h-5 w-5 flex items-center justify-center text-[#a3aab5] hover:text-[#eceef2]"
                        >
                          <Play className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSfxCue(cue.id)}
                          aria-label={`Delete ${cue.label}`}
                          className="h-5 w-5 flex items-center justify-center text-[#707885] hover:text-[#f87171]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <select
                          aria-label="SFX type"
                          value={cue.kind}
                          onChange={(e) => onUpdateSfxCue(cue.id, { kind: e.target.value as SfxKind })}
                          className="bg-[#0e0f11] border border-[#2c313a] text-[#c7cdd6] text-[10px] px-1 py-0.5 rounded-sm"
                        >
                          <option value="soft-tick">Tick</option>
                          <option value="shutter">Shutter</option>
                          <option value="whoosh">Whoosh</option>
                          <option value="low-impact">Sub Hit</option>
                          <option value="chime">Chime</option>
                        </select>
                        <input
                          type="number"
                          aria-label="SFX time in seconds"
                          min={0}
                          step={0.1}
                          value={cue.timeSec}
                          onChange={(e) =>
                            onUpdateSfxCue(cue.id, { timeSec: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="bg-[#0e0f11] border border-[#2c313a] text-[#c7cdd6] text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-sm"
                        />
                        <input
                          type="number"
                          aria-label="SFX gain in dB"
                          min={-24}
                          max={6}
                          step={1}
                          value={cue.gainDb}
                          onChange={(e) =>
                            onUpdateSfxCue(cue.id, { gainDb: Number(e.target.value) || 0 })
                          }
                          className="bg-[#0e0f11] border border-[#2c313a] text-[#c7cdd6] text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-sm"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'project' && (
          <div>
            <div className={sectionCls}>
              <h3 className="text-[11px] font-semibold text-[#eceef2]">Sequence Format</h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls} htmlFor="proj-aspect">
                    Aspect Ratio
                  </label>
                  <select
                    id="proj-aspect"
                    value={project.settings.aspectRatio}
                    onChange={(e) => {
                      const ratio = e.target.value as AspectRatio;
                      const defaultRes = RESOLUTION_PRESETS[ratio][0].label;
                      onUpdateSettings({ aspectRatio: ratio, resolution: defaultRes });
                    }}
                    className={inputCls}
                  >
                    <option value="16:9">16:9 Landscape</option>
                    <option value="9:16">9:16 Vertical</option>
                    <option value="1:1">1:1 Square</option>
                    <option value="4:5">4:5 Portrait</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="proj-res">
                    Resolution
                  </label>
                  <select
                    id="proj-res"
                    value={project.settings.resolution}
                    onChange={(e) => onUpdateSettings({ resolution: e.target.value })}
                    className={`${inputCls} font-mono`}
                  >
                    {RESOLUTION_PRESETS[project.settings.aspectRatio].map((preset) => (
                      <option key={preset.label} value={preset.label}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls} htmlFor="proj-fps">
                    Frame Rate
                  </label>
                  <select
                    id="proj-fps"
                    value={project.settings.frameRate}
                    onChange={(e) =>
                      onUpdateSettings({ frameRate: Number(e.target.value) as FrameRate })
                    }
                    className={`${inputCls} font-mono`}
                  >
                    <option value={24}>24 fps</option>
                    <option value={25}>25 fps</option>
                    <option value={30}>30 fps</option>
                    <option value={60}>60 fps</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="proj-dur">
                    Target Dur. (s)
                  </label>
                  <input
                    id="proj-dur"
                    type="number"
                    min={5}
                    max={180}
                    step={1}
                    value={project.settings.targetDurationSec}
                    onChange={(e) =>
                      onUpdateSettings({
                        targetDurationSec: Math.max(5, Math.min(180, Number(e.target.value) || 30)),
                      })
                    }
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </div>

            <div className={sectionCls}>
              <h3 className="text-[11px] font-semibold text-[#eceef2]">Brand Identity & Continuity</h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls} htmlFor="brand-name">
                    Brand Name
                  </label>
                  <input
                    id="brand-name"
                    type="text"
                    value={project.brand.name}
                    onChange={(e) => onUpdateBrand({ name: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="brand-line">
                    Product / Line
                  </label>
                  <input
                    id="brand-line"
                    type="text"
                    value={project.brand.productLine}
                    onChange={(e) => onUpdateBrand({ productLine: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[10px] text-[#8b939e]" htmlFor="brand-accent">
                  Accent
                </label>
                <input
                  id="brand-accent"
                  type="color"
                  value={project.brand.accentHex}
                  onChange={(e) => onUpdateBrand({ accentHex: e.target.value })}
                  className="w-7 h-6 bg-transparent border border-[#2c313a] rounded-sm cursor-pointer"
                />
                <span className="font-mono text-[10px] text-[#a3aab5]">
                  {project.brand.accentHex}
                </span>
              </div>

              <div>
                <span className={labelCls}>Continuity Palette</span>
                <div className="flex items-center gap-1.5">
                  {project.brand.palette.map((hex, i) => (
                    <div
                      key={`${hex}-${i}`}
                      className="h-5 flex-1 rounded-sm border border-[#2c313a]"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>

              <input
                ref={logoFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadBrandLogo(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => logoFileRef.current?.click()}
                className="w-full h-7 flex items-center justify-center gap-1.5 bg-[#1c1f24] hover:bg-[#262b33] border border-[#2c313a] text-[11px] text-[#eceef2] rounded-sm"
              >
                <Upload className="w-3 h-3" />
                <span>{project.brand.logoDataUrl ? 'Replace Brand Logo' : 'Upload Brand Logo'}</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'brief' && (
          <div className="py-3 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold text-[#eceef2]">Production Direction</h3>
              <button
                type="button"
                onClick={onOpenBriefModal}
                className="h-6 px-2 bg-[#23272e] hover:bg-[#2e343f] border border-[#363c46] text-[10px] font-medium text-[#eceef2] rounded-sm"
              >
                New Brief
              </button>
            </div>

            {(
              [
                ['objective', '1. Commercial Objective'],
                ['audience', '2. Intended Audience'],
                ['visualStyle', '3. Visual Style & Continuity'],
                ['musicDirection', '4. Music Arrangement'],
                ['soundDirection', '5. Sound Design & Foley'],
                ['transitionStrategy', '6. Transition Strategy'],
                ['endFrameNote', '7. Final Brand Frame'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className={labelCls} htmlFor={`brief-${key}`}>
                  {label}
                </label>
                <textarea
                  id={`brief-${key}`}
                  rows={2}
                  value={project.brief[key]}
                  onChange={(e) => onUpdateBrief({ [key]: e.target.value })}
                  className={`${inputCls} resize-none leading-relaxed`}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
