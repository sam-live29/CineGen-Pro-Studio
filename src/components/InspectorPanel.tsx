import React, { useRef, useState } from 'react';
import { Play, Trash2, Loader2, Copy, Check, ChevronDown } from 'lucide-react';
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
import { RESOLUTION_PRESETS, evaluateVoiceoverFit } from '../utils/timecode';

export type InspectorTab = 'generate' | 'audio' | 'settings';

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
  'w-full bg-[#0e1013] border-b border-[#2a2f38] focus:border-[#d97724] text-[#eceef2] text-[12px] px-2 py-1.5 outline-none transition-colors';
const labelCls = 'block text-[11px] text-[#7c8593] mb-1';
const sectionCls = 'py-4 border-b border-[#20242b] space-y-3';
const actionBtnCls =
  'h-8 px-3 bg-[#1d2027] hover:bg-[#262b34] text-[12px] font-medium text-[#e2e6ed] rounded-[2px] transition-colors disabled:opacity-40 whitespace-nowrap';

function buildFramePrompt(project: ProductionProject, scene: Scene): string {
  const parts = [
    scene.visualNotes.trim(),
    scene.framing ? `Framing: ${scene.framing}.` : '',
    scene.lighting ? `Lighting: ${scene.lighting}.` : '',
    scene.composition ? `Composition: ${scene.composition}.` : '',
    project.brief.visualStyle ? `Style: ${project.brief.visualStyle}.` : '',
    project.brand.palette.length > 0 ? `Palette: ${project.brand.palette.join(', ')}.` : '',
    `Aspect ratio: ${project.settings.aspectRatio}, ${project.settings.resolution}.`,
  ].filter(Boolean);
  return parts.join(' ');
}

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
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const selectedIndex = selectedScene
    ? project.scenes.findIndex((s) => s.id === selectedScene.id)
    : -1;
  const voFit = selectedScene ? evaluateVoiceoverFit(selectedScene) : null;

  const isVertical = project.settings.aspectRatio === '9:16';
  const maxHeadline = isVertical ? 22 : 34;
  const maxSubline = isVertical ? 42 : 68;

  const handleCopyPrompt = async () => {
    if (!selectedScene) return;
    const text = buildFramePrompt(project, selectedScene);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setCopiedPrompt(false);
    }
  };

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
      aria-label="Generation, audio, and project settings"
      className="flex flex-col h-full bg-[#141619] min-h-0"
    >
      {/* Clean Enterprise Underline Tabs */}
      <div className="h-10 shrink-0 flex items-stretch border-b border-[#23272e] px-3 gap-4">
        {([
          ['generate', 'Generate'],
          ['audio', 'Audio'],
          ['settings', 'Settings'],
        ] as const).map(([tab, label]) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onChangeTab(tab)}
              className={`text-[12px] font-medium border-b-2 transition-colors whitespace-nowrap px-0.5 ${
                active
                  ? 'border-[#d97724] text-[#eceef2]'
                  : 'border-transparent text-[#78808e] hover:text-[#cfd5df]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 pb-8 min-h-0">
        {activeTab === 'generate' && (
          <div>
            {/* 1. Full Commercial Plan / Storyboard Generation */}
            <div className={sectionCls}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[12px] font-semibold text-[#eceef2]">Storyboard</h2>
                <button
                  type="button"
                  onClick={onOpenBriefModal}
                  className="h-7 px-2.5 bg-[#eceef2] hover:bg-white text-[#0e0f11] text-[11px] font-semibold rounded-[2px] transition-colors whitespace-nowrap"
                >
                  Generate Plan
                </button>
              </div>
              <p className="text-[11px] text-[#7c8593] leading-relaxed line-clamp-2">
                {project.brief.objective || 'Create a directed scene-by-scene commercial plan from a brief.'}
              </p>
            </div>

            {selectedScene && (
              <>
                {/* 2. Scene Visual Asset & Frame Prompt */}
                <div className={sectionCls}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-[12px] font-semibold text-[#eceef2]">
                      Scene {String(selectedIndex + 1).padStart(2, '0')} Visual
                    </h2>
                    <span className="font-mono tabular-nums text-[11px] text-[#7c8593]">
                      {selectedScene.durationSec.toFixed(1)}s
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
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

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] text-[#7c8593]" htmlFor="scene-prompt">
                        Visual Prompt
                      </label>
                      <button
                        type="button"
                        onClick={handleCopyPrompt}
                        className="inline-flex items-center gap-1 text-[11px] text-[#9ea6b2] hover:text-[#eceef2] transition-colors"
                      >
                        {copiedPrompt ? <Check className="w-3 h-3 text-[#8fd1a6]" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedPrompt ? 'Copied' : 'Copy Prompt'}</span>
                      </button>
                    </div>
                    <textarea
                      id="scene-prompt"
                      rows={3}
                      value={selectedScene.visualNotes}
                      onChange={(e) =>
                        onUpdateScene(selectedScene.id, (s) => ({
                          ...s,
                          visualNotes: e.target.value,
                        }))
                      }
                      placeholder="Describe subject, lighting, lens, and action for this scene…"
                      className={`${inputCls} resize-none leading-relaxed`}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-[#6e7682] truncate">
                      {selectedScene.mediaName || (selectedScene.mediaUrl ? 'Current frame' : 'No file')}
                    </span>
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
                      className={actionBtnCls}
                    >
                      Upload Image / Video
                    </button>
                  </div>
                </div>

                {/* 3. Voiceover Audio Generation */}
                <div className={sectionCls}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-[12px] font-semibold text-[#eceef2]">Voiceover</h2>
                    {voFit && voFit.wordCount > 0 && (
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          voFit.status === 'overflow'
                            ? 'text-[#f87171]'
                            : voFit.status === 'tight'
                              ? 'text-[#e8a44c]'
                              : 'text-[#8fd1a6]'
                        }`}
                      >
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
                    placeholder="Write concise narration timed to this scene…"
                    className={`${inputCls} resize-none leading-relaxed`}
                  />

                  <div className="grid grid-cols-4 gap-3 items-start">
                    <div className="col-span-3">
                      <label className={labelCls} htmlFor="vo-delivery">
                        Delivery
                      </label>
                      <textarea
                        id="vo-delivery"
                        rows={2}
                        value={selectedScene.voiceover.delivery}
                        onChange={(e) =>
                          onUpdateScene(selectedScene.id, (s) => ({
                            ...s,
                            voiceover: { ...s.voiceover, delivery: e.target.value },
                          }))
                        }
                        className={`${inputCls} resize-none leading-snug`}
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

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        !selectedScene.voiceover.script.trim() || voBusySceneId === selectedScene.id
                      }
                      onClick={() => onSynthesizeSceneVo(selectedScene.id)}
                      className={`flex-1 ${actionBtnCls} flex items-center justify-center gap-1.5`}
                    >
                      {voBusySceneId === selectedScene.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {selectedScene.voiceover.source === 'tts'
                          ? 'Regenerate Voiceover'
                          : 'Generate Voiceover'}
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
                      className={actionBtnCls}
                    >
                      Upload
                    </button>
                  </div>

                  {selectedScene.voiceover.source !== 'script-only' && (
                    <p className="text-[11px] font-mono text-[#8fd1a6]">
                      {selectedScene.voiceover.source === 'tts' ? 'Generated WAV' : 'Uploaded audio'}
                      {selectedScene.voiceover.actualDurationSec
                        ? ` · ${selectedScene.voiceover.actualDurationSec.toFixed(2)}s`
                        : ''}
                    </p>
                  )}
                </div>

                {/* 4. Revise Selected Scene by Prompt */}
                <form onSubmit={handleReviseSubmit} className={sectionCls}>
                  <label className="block text-[12px] font-semibold text-[#eceef2]" htmlFor="scene-revise">
                    Revise Scene {String(selectedIndex + 1).padStart(2, '0')}
                  </label>
                  <textarea
                    id="scene-revise"
                    rows={2}
                    value={reviseInput}
                    onChange={(e) => setReviseInput(e.target.value)}
                    placeholder="e.g. Slower push-in, cooler lighting, tighten narration"
                    className={`${inputCls} resize-none leading-relaxed`}
                  />
                  <button
                    type="submit"
                    disabled={reviseBusy || !reviseInput.trim()}
                    className={`w-full ${actionBtnCls} flex items-center justify-center gap-1.5`}
                  >
                    {reviseBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Apply Revision</span>
                  </button>
                  {reviseFeedback && (
                    <p
                      className={`text-[11px] leading-snug ${
                        reviseFeedback.kind === 'ok' ? 'text-[#8fd1a6]' : 'text-[#f87171]'
                      }`}
                    >
                      {reviseFeedback.text}
                    </p>
                  )}
                </form>

                {/* 5. Secondary Scene Direction (Motion, Grade, Overlay) */}
                <details className="group pt-3">
                  <summary className="list-none cursor-pointer flex items-center justify-between text-[12px] font-medium text-[#9ea6b2] hover:text-[#eceef2] py-1">
                    <span>Motion, grade & overlay</span>
                    <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="pt-3 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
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
                      <div className="flex items-center justify-between text-[11px] text-[#7c8593] mb-1">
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

                    <div className="grid grid-cols-2 gap-3">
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
                              transitionDurationSec: Math.max(
                                0,
                                Math.min(2.5, Number(e.target.value) || 0)
                              ),
                            }))
                          }
                          className={`${inputCls} font-mono tabular-nums disabled:opacity-35`}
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

                    <div className="pt-2 border-t border-[#1f2329] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[#b5bcc7]">On-Screen Text</span>
                        <label className="flex items-center gap-1.5 text-[11px] text-[#9ea6b2] cursor-pointer">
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
                          End-frame mark
                        </label>
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] text-[#7c8593] mb-0.5">
                          <label htmlFor="overlay-hl">Headline</label>
                          <span
                            className={`font-mono tabular-nums ${
                              selectedScene.overlay.headline.length > maxHeadline ? 'text-[#e8a44c]' : ''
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
                        <div className="flex justify-between text-[11px] text-[#7c8593] mb-0.5">
                          <label htmlFor="overlay-sub">Subline</label>
                          <span
                            className={`font-mono tabular-nums ${
                              selectedScene.overlay.subline.length > maxSubline ? 'text-[#e8a44c]' : ''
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
                      <div className="grid grid-cols-2 gap-3">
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
                  </div>
                </details>
              </>
            )}
          </div>
        )}

        {activeTab === 'audio' && (
          <div>
            <div className={sectionCls}>
              <div className="flex items-center justify-between">
                <h2 className="text-[12px] font-semibold text-[#eceef2]">Voiceover</h2>
                <button
                  type="button"
                  onClick={() => onUpdateVoTrack({ muted: !project.voTrack.muted })}
                  className={`text-[11px] font-mono ${
                    project.voTrack.muted ? 'text-[#f87171]' : 'text-[#8b939e] hover:text-[#eceef2]'
                  }`}
                >
                  {project.voTrack.muted ? 'Muted' : 'Mute'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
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
                <div className="flex justify-between text-[11px] text-[#7c8593] mb-1">
                  <label htmlFor="vo-duck">Duck music under narration</label>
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
                  Direction
                </label>
                <textarea
                  id="vo-style"
                  rows={2}
                  value={project.voTrack.style}
                  onChange={(e) => onUpdateVoTrack({ style: e.target.value })}
                  className={`${inputCls} resize-none leading-snug`}
                />
              </div>
            </div>

            <div className={sectionCls}>
              <div className="flex items-center justify-between">
                <h2 className="text-[12px] font-semibold text-[#eceef2]">Music</h2>
                <button
                  type="button"
                  onClick={() => onUpdateMusicTrack({ muted: !project.musicTrack.muted })}
                  className={`text-[11px] font-mono ${
                    project.musicTrack.muted ? 'text-[#f87171]' : 'text-[#8b939e] hover:text-[#eceef2]'
                  }`}
                >
                  {project.musicTrack.muted ? 'Muted' : 'Mute'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3">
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
                <div className="flex justify-between text-[11px] text-[#7c8593] mb-1">
                  <label htmlFor="music-gain">Gain</label>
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

              <div className="grid grid-cols-2 gap-3">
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
                className={`w-full ${actionBtnCls}`}
              >
                Upload Music Track
              </button>
            </div>

            <div className="pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[12px] font-semibold text-[#eceef2]">Sound Effects</h2>
                <button
                  type="button"
                  onClick={onAddSfxCue}
                  className="text-[11px] font-medium text-[#9ea6b2] hover:text-[#eceef2]"
                >
                  + Add Cue
                </button>
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-[#7c8593] mb-1">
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

              <div className="divide-y divide-[#1f2329]">
                {project.sfxCues.map((cue) => {
                  const isSel = cue.id === selectedSfxId;
                  return (
                    <div
                      key={cue.id}
                      className={`py-2.5 space-y-1.5 ${isSel ? 'bg-[#1a1d22] -mx-4 px-4' : ''}`}
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          aria-label="SFX cue label"
                          value={cue.label}
                          onChange={(e) => onUpdateSfxCue(cue.id, { label: e.target.value })}
                          className="flex-1 bg-transparent text-[12px] text-[#eceef2] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => onAuditionSfx(cue)}
                          aria-label={`Audition ${cue.label}`}
                          className="h-6 w-6 flex items-center justify-center text-[#8b939e] hover:text-[#eceef2]"
                        >
                          <Play className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSfxCue(cue.id)}
                          aria-label={`Delete ${cue.label}`}
                          className="h-6 w-6 flex items-center justify-center text-[#636b77] hover:text-[#f87171]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          aria-label="SFX type"
                          value={cue.kind}
                          onChange={(e) => onUpdateSfxCue(cue.id, { kind: e.target.value as SfxKind })}
                          className="bg-[#0e1013] border-b border-[#2a2f38] text-[#c7cdd6] text-[11px] px-1.5 py-1 outline-none"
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
                          className="bg-[#0e1013] border-b border-[#2a2f38] text-[#c7cdd6] text-[11px] font-mono tabular-nums px-1.5 py-1 outline-none"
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
                          className="bg-[#0e1013] border-b border-[#2a2f38] text-[#c7cdd6] text-[11px] font-mono tabular-nums px-1.5 py-1 outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div>
            <div className={sectionCls}>
              <h2 className="text-[12px] font-semibold text-[#eceef2]">Output Format</h2>
              <div className="grid grid-cols-2 gap-3">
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

              <div className="grid grid-cols-2 gap-3">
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
              <h2 className="text-[12px] font-semibold text-[#eceef2]">End-Frame Identity</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="brand-name">
                    Client / Brand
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
                <label className="text-[11px] text-[#7c8593]" htmlFor="brand-accent">
                  Accent
                </label>
                <input
                  id="brand-accent"
                  type="color"
                  value={project.brand.accentHex}
                  onChange={(e) => onUpdateBrand({ accentHex: e.target.value })}
                  className="w-6 h-5 bg-transparent cursor-pointer"
                />
                <span className="font-mono text-[11px] text-[#9ea6b2]">
                  {project.brand.accentHex}
                </span>
              </div>

              <div>
                <span className={labelCls}>Continuity Palette</span>
                <div className="flex items-center gap-1">
                  {project.brand.palette.map((hex, i) => (
                    <div
                      key={`${hex}-${i}`}
                      className="h-4 flex-1"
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
                className={`w-full ${actionBtnCls}`}
              >
                {project.brand.logoDataUrl ? 'Replace End-Frame Logo' : 'Upload End-Frame Logo'}
              </button>
            </div>

            <div className="pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[12px] font-semibold text-[#eceef2]">Production Brief</h2>
                <button
                  type="button"
                  onClick={onOpenBriefModal}
                  className="text-[11px] font-medium text-[#d97724] hover:text-[#e58835]"
                >
                  New Plan
                </button>
              </div>
              {(
                [
                  ['objective', 'Objective'],
                  ['audience', 'Audience'],
                  ['visualStyle', 'Visual Style'],
                  ['musicDirection', 'Music Direction'],
                  ['soundDirection', 'Sound Design'],
                  ['transitionStrategy', 'Transitions'],
                  ['endFrameNote', 'Final Frame'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className={labelCls} htmlFor={`brief-${key}`}>
                    {label}
                  </label>
                  <textarea
                    id={`brief-${key}`}
                    rows={3}
                    value={project.brief[key]}
                    onChange={(e) => onUpdateBrief({ [key]: e.target.value })}
                    className={`${inputCls} resize-none leading-relaxed`}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
