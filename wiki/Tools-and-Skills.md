# Tools and Skills

Production Studio bundles **18 clean native skills**, **1,056 executable video recipes**, and **zero-dependency helper tools** so every workflow stays fast, license-clean (`MITNC-1.0`), and lightweight.

## 18 Installed Skills (`skills/`)

| Skill | When it applies |
| --- | --- |
| `app-commercial` | App, SaaS & product launch commercials |
| `social-reels` | Vertical `9:16` Instagram Reels, TikTok & YouTube Shorts |
| `luxury-brand-film` | Luxury, watch, fragrance, hardware & monochrome films |
| `kinetic-explainer` | Tutorials, explainers, changelogs & B2B promos |
| `documentary-and-story` | Founder stories, cafe/lifestyle & warm 35mm lookbooks |
| `voiceover-and-sound` | Clean speech-only default, WAV timing & optional ducking/SFX |
| `storyboard-continuity` | 7-point visual continuity & palette locking checklist |
| `platform-safe-zones` | Exact margin rules per social & web format |
| `hook-and-retention` | First-2-second scroll-stoppers & duration-matched beat counts |
| `product-demo-ui` | Clean app/SaaS UI framing without garbled generated text |
| `typography-and-lower-thirds` | Contrast polarity, word-wrap limits & logo end-frame layout |
| `script-to-storyboard` | Converting raw copy/tables into exact frame-snapped scenes |
| `image-prompt-engineering` | 6-part locked-palette, negative-space image prompt formula |
| `qa-and-export-check` | Preflight validation & H.264/AAC MP4 export readiness |
| `cinematic-lighting` | Lighting setups, color temperature & continuity |
| `shot-composition` | Shot scales, framing rules & depth layering |
| `genre-templates` | 20 commercial & film genre beat blueprints |
| `narrative-structure` | PAS, AIDA, Before-After-Bridge & 5-stage arc rules |

See `skills/VERIFIED-SOURCES.md` for the GitHub API license & compatibility audit of external public repositories.

## 1,056 Executable Recipes (`src/utils/recipeCatalog.ts`)

Instead of dumping 1,000+ unverified third-party markdown files into the repo, `recipeCatalog.ts` computes **1,056 unique, typed, searchable production recipes** (`12 styles × 8 platforms × 11 genre arcs`) on demand with zero bloat:

- `listSkillRecipes()` — returns all 1,056 verified recipes
- `searchSkillRecipes(query, limit)` — keyword search across style, platform, ratio, genre, color grade, and transition

## Built-In Helping Tools

### CLI Scripts (`scripts/`)

```bash
npm run tool:check
```
Verifies `src/data/defaultProject.ts`, confirms every local `/src/assets/...` image and WAV exists on disk, checks that WAV durations fit inside their scenes, and runs full production validation.

```bash
npm run tool:trim-wav -- src/assets/audio/clip.wav
```
Trims dead leading/trailing silence from any 16-bit PCM WAV clip, applies a smooth 12 ms fade-in / 28 ms fade-out to eliminate edge clicks or pinch sounds, and prints exact `durationSec`, sample rate, channels, and peak level (`dBFS`).

### Helper Library (`src/utils/promptBuilder.ts`)

Pure TypeScript utilities with zero extra dependencies:

- `buildSceneImagePrompt(opts)` — builds cohesive, watermark-free image prompts with locked palettes and caption-safe negative space
- `estimateSpeechDurationSec(script, wpm?)` — estimates realistic speaking time with punctuation pauses
- `allocateSceneDurations(weights, totalDurationSec, fps?)` — splits total runtime into frame-snapped scene durations with zero rounding drift
- `suggestCameraSequence(sceneCount, includeStaticEndFrame?)` — picks complementary non-repeating camera moves
- `generateSubtitlesSrt(project)` / `generateSubtitlesVtt(project)` — exports time-synced `.srt` and `.vtt` caption files straight from the storyboard
