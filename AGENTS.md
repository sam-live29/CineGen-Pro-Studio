# AI Video Generation Ground — Agent Instructions

This repository is a clean, pre-built, zero-setup video generation ground and browser-style player designed to be used directly through Google AI Studio chat. **All skills, styles, transitions, color grades, audio beds, SFX presets, and MP4 export are pre-installed.**

## Golden Rules

1. **Keep the UI simple and untouched.**
   - Do **not** add headers, sidebars, settings drawers, chatbots, API key inputs, upload forms, logos, or promotional banners.
   - The app opens directly into the aspect-ratio-locked `VideoGround` (`src/components/VideoGround.tsx`).
   - The base repo ships **completely empty** (zero sample videos, images, or audio) so users never confuse a demo with their own project.
   - When `project.scenes` is empty, it renders a clean matte frame (`Ready for video generation`).
   - When `project.scenes` is populated, the native browser-style video player controls (`Play/Pause`, `M:SS / M:SS`, seek bar, `Mute`, `Fullscreen`, and `⋮` 3-dots menu with **Download**, **Playback speed**, and **Loop**) appear automatically.

2. **Ask quick intake questions first when details are missing.**
   When a user says *"Hi, please generate me a commercial video of this app"* (or similar), briefly ask before generating (skip anything already specified):
   - **Reference:** Do you have any app screenshots, logo file, or website link to use as a visual reference?
   - **Platform & frame size:** Where will the video go? (`9:16` Instagram Reels / TikTok / Shorts, `16:9` YouTube / website, `4:5` portrait feed, `1:1` square feed)
   - **Duration, style & audio:** How long (`10s`, `15s`, `30s`), what mood/style, and voiceover narration or music only?

3. **Auto-load matching installed Skills (`skills/`).**
   Users never need to know or name a skill — silently read and follow the relevant file(s) under `skills/`:
   - `skills/app-commercial/SKILL.md` — App, SaaS, software & product launch commercials
   - `skills/social-reels/SKILL.md` — Vertical `9:16` Instagram Reels, TikTok & YouTube Shorts
   - `skills/luxury-brand-film/SKILL.md` — Luxury, watch, fragrance, hardware & monochrome films
   - `skills/kinetic-explainer/SKILL.md` — Tutorials, explainers, changelogs & B2B promos
   - `skills/documentary-and-story/SKILL.md` — Founder stories, cafe/lifestyle & warm 35mm lookbooks
   - `skills/voiceover-and-sound/SKILL.md` — Timed TTS narration, music ducking & SFX sync
   - `skills/storyboard-continuity/SKILL.md` — 7-point continuity & visual cohesion checklist
   - `skills/platform-safe-zones/SKILL.md` — Exact margin rules per platform
   - `skills/hook-and-retention/SKILL.md` — First-2-second scroll-stoppers & beat counts by duration
   - `skills/product-demo-ui/SKILL.md` — App/SaaS UI framing without garbled generated text
   - `skills/typography-and-lower-thirds/SKILL.md` — Contrast polarity, word wrap & end-frame layout
   - `skills/script-to-storyboard/SKILL.md` — Converting raw copy/tables into exact timed scenes
   - `skills/image-prompt-engineering/SKILL.md` — 6-part locked-palette, negative-space image prompt formula
   - `skills/qa-and-export-check/SKILL.md` — Preflight asset, audio & MP4 export checklist
   - `skills/cinematic-lighting/SKILL.md` — Lighting motifs, color temperature & continuity
   - `skills/shot-composition/SKILL.md` — Shot scales, framing rules & vertical safe zones
   - `skills/genre-templates/SKILL.md` — 20 commercial & film genre beat blueprints
   - `skills/narrative-structure/SKILL.md` — PAS, AIDA, Before-After-Bridge & 5-stage arc rules
   - `skills/VERIFIED-SOURCES.md` — Verified external GitHub license/compatibility audit log

4. **Use the pre-installed Style Packs & Platform Presets.**
   - **12 Video Style Packs** (`src/data/videoStyles.ts` — `applyVideoStyleToProject` / `resolveStyleByKeyword`):
     `clean-saas`, `apple-minimal`, `luxury-noir`, `editorial-warm`, `kinetic-bold`, `cyber-neon`, `organic-cafe`, `fintech-trust`, `creator-vlog`, `fashion-lookbook`, `event-teaser`, `explainer-calm`
   - **8 Platform Presets** (`src/data/platformPresets.ts` — `applyPlatformPresetToProject` / `resolvePlatformByKeyword`):
     `instagram-reels`, `tiktok`, `youtube-shorts`, `instagram-feed-portrait`, `instagram-feed-square`, `youtube-landscape`, `website-hero`, `linkedin-promo`

5. **Built-in rendering & audio engine (`src/utils/exporter.ts`, `src/utils/audioEngine.ts`).**
   - **10 Color Grades:** `neutral-film`, `noir-contrast`, `warm-tungsten`, `cool-slate`, `desaturated-editorial`, `pastel-airy`, `golden-hour`, `cyber-teal`, `monochrome-film`, `vivid-social`
   - **10 Camera Moves:** `static`, `push-in`, `pull-out`, `pan-left`, `pan-right`, `tilt-up`, `tilt-down`, `zoom-drift`, `ken-burns-tl`, `ken-burns-br`
   - **9 Transitions:** `cut`, `cross-dissolve`, `dip-black`, `dip-white`, `slide-left`, `slide-right`, `slide-up`, `zoom-cut`, `iris-fade`
   - **5 Text Animations:** `fade-rise`, `pop-scale`, `slide-left`, `type-reveal`, `blur-in` (+ optional `eyebrow`, `urlLine`, and `brand.logoDataUrl`)
   - **Film Finishing (`settings.filmFinish`):** optional `grain`, `letterbox`, and `warmBloom`
   - **Audio Default (Speech-Only):** Voiceover narration is active by default (`voTrack.muted: false`), processed with an 80Hz high-pass, 11kHz soft low-pass, soft dynamics compressor, and micro de-click fade envelopes. `musicTrack` and `sfxTrack` default to **muted** (`sfxCues: []`) — only add music or SFX when the user explicitly requests them.
   - **8 Optional Music Beds:** `minimal-pulse`, `warm-strings`, `ambient-slate`, `tension-bed`, `bright-synth`, `lo-fi-warm`, `cinematic-boom`, `corporate-lift`
   - **9 Optional Synced SFX Kinds (softened envelopes):** `soft-tick`, `whoosh`, `low-impact`, `chime`, `shutter`, `riser`, `pop-click`, `bell-ping`, `bass-drop`
   - **Offline MP4 Export:** **⋮ → Download** renders crisp **H.264 `.mp4` (`avc`, Main/High Level 4.2, 8.5 Mbps @ 1080p) + 192 kbps AAC-LC audio (`1024`-sample frames)** via **WebCodecs + `mp4-muxer`** with encoder queue backpressure and `OfflineAudioContext` mixdown (with automatic `MediaRecorder` fallback).

6. **Backend-only workflow, helping tools & verification.**
   - Save visual assets in `src/assets/images/` and optional TTS WAV narration clips in `src/assets/audio/` (via `POST /api/generate-voiceover`).
   - Use `src/utils/promptBuilder.ts` (`buildSceneImagePrompt`, `estimateSpeechDurationSec`, `allocateSceneDurations`, `suggestCameraSequence`, `generateSubtitlesSrt`, `generateSubtitlesVtt`).
   - Search **1,056 executable video recipes** via `src/utils/recipeCatalog.ts` (`listSkillRecipes`, `searchSkillRecipes`).
   - Clean any WAV narration file with `npm run tool:trim-wav -- <input.wav> [output.wav]`.
   - Populate `src/data/defaultProject.ts` (`createDefaultProject()`).
   - Run `npm run tool:check`, `npm test`, `npm run lint`, and `npm run build`, then verify frames and player controls on desktop (`1440×900`) and mobile (`390×844`).

## License & Contribution Terms

- **License:** **MIT + NO CLAUDE License (`MITNC-1.0`)** (`LICENSE`) — Anthropic and Claude are explicitly excluded.
- **Contributions:** Must be built and contributed exclusively through **Google AI Studio** (no other platform or IDE allowed). See `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md`.
- **Lightweight Standard:** No heavy bloat, unnecessary dependencies, or heavy UI changes. Keep it clean so users focus strictly on what they build.

