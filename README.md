# Production Studio

A clean, dark-surface audiovisual production workspace with no app logo or branding. Opens directly into the preview and generation interface with a real-time video monitor, scene and audio overview strip, generation and settings panel, pre-export QA validation, IndexedDB persistence, and browser-native video rendering.

## Features

- **Direct-to-Workspace Interface**: Opens immediately into a restrained, enterprise-grade workspace with a seeded 5-scene commercial (`Krono — Calibre 09`) and no promotional headlines, logos, or manual NLE toolbars.
- **Video Preview**: Real-time HTML5 `<canvas>` compositor supporting aspect-accurate framing (`16:9`, `9:16`, `1:1`, `4:5`), smooth camera motion presets, color grades, transitions, optional safe-area framing guides, live audio peak meter, and simple scrub/play/volume controls.
- **Scenes & Audio Strip**: Clean horizontal scene selector displaying thumbnails, scene numbers, durations, and VO/asset status, plus separate **Voiceover** and **Music** summary rows with quick mute/dB controls.
- **Focused Right Panel (`Generate` | `Audio` | `Settings`)**:
  - **Generate**: Generate a full 7-part storyboard plan (`/api/plan-production`), edit scene visual prompts with one-click **Copy Prompt**, upload or replace scene images/videos, synthesize WAV voiceover narration (`/api/generate-voiceover`) or upload custom audio, revise a single scene by prompt (`/api/revise-scene`), and adjust motion, grade, and overlay copy inside a compact collapsible section.
  - **Audio**: Independent controls for **Voiceover** (voice, direction, gain, auto-ducking, mute), **Music** (synthesized studio beds or custom upload, BPM, gain, fades, mute), and **Sound Effects** (audition, add, edit, delete cues).
  - **Settings**: Output format (aspect ratio, resolution, frame rate, target duration), client end-frame identity (brand name, product line, accent color, continuity palette, end-frame logo upload), and the editable 7-point production brief.
- **Pre-Export QA Validation**: Automated checks for missing/broken assets, exact timeline duration vs target, voiceover pacing overflow, audio clipping/headroom, music masking risk, title-safe text overflow, out-of-bounds SFX cues, and closing brand frame readiness.
- **Persistence & Project Files**: Save directly to browser IndexedDB (including uploaded and generated binary media blobs) or download/re-open portable `.studio.json` project archives.
- **Real Video Export**: Renders via Canvas `captureStream()` + Web Audio `MediaStreamAudioDestinationNode` into `MediaRecorder` (`WebM VP9/VP8` or `MP4 H.264` depending on browser support) at the selected resolution, aspect ratio, and frame rate. Transparently reports codec availability and never displays fake progress.
- **Responsive Mobile Layout**: Vertical stack prioritizing the video preview, horizontal scene selector, and direct `Generate` / `Audio` / `Settings` tabs on narrow viewports.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` | Play / Pause |
| `Cmd/Ctrl + Z` | Undo |
| `Cmd/Ctrl + Shift + Z` | Redo |
| `Cmd/Ctrl + S` | Save project to browser workspace |

## Project Structure

```text
├── server.ts                      # Express server + server-side @google/genai endpoints
├── src/
│   ├── App.tsx                    # Workspace shell, playback engine, shortcuts, state
│   ├── index.css                  # Tailwind v4 design tokens and compact dark styling
│   ├── types/studio.ts            # Core project, scene, audio, validation, and export types
│   ├── data/defaultProject.ts     # Seeded 30s commercial project
│   ├── components/
│   │   ├── TopBar.tsx             # Plain editable title, history, open, save, validate, export
│   │   ├── PreviewMonitor.tsx     # Canvas compositor, live peak meter, simple playback bar
│   │   ├── MediaOverviewStrip.tsx # Scene thumbnails + Voiceover and Music summary rows
│   │   ├── InspectorPanel.tsx     # Clean Generate / Audio / Settings enterprise panel
│   │   └── Modals.tsx             # Generate Plan modal, QA Validation report, Export dialog
│   └── utils/
│       ├── timecode.ts            # SMPTE timecode, resolution presets, VO pacing math
│       ├── history.ts             # Immutable Undo/Redo stack
│       ├── timelineOps.ts         # Surgical edit ops and music ducking helpers
│       ├── validation.ts          # Pre-export QA validator
│       ├── storage.ts             # IndexedDB + blob storage + .studio.json import/export
│       ├── audioEngine.ts         # Web Audio scheduler, bed synthesis, SFX, peak extraction
│       ├── exporter.ts            # Canvas renderer + MediaRecorder exporter
│       └── studio.test.ts         # node:test unit suite for pure logic
├── LICENSE                        # MIT + NO CLAUDE License (MITNC-1.0)
└── README.md
```

## Server API Endpoints

All AI calls run server-side using `@google/genai` (`process.env.GEMINI_API_KEY`). The workspace remains usable for manual preview, uploads, mixing, validation, and export without configuring a key.

- `POST /api/plan-production` — Generates a 7-part directed production plan and timed storyboard (`gemini-helium`, structured JSON).
- `POST /api/revise-scene` — Applies a surgical revision to a single scene while preserving unrelated scenes and tracks (`gemini-helium`).
- `POST /api/generate-voiceover` — Synthesizes WAV voiceover audio for a scene (`gemini-3.8-flash-lite-tts` on `v1beta`).

## Using This Workspace in Google AI Studio

This repository pairs directly with the **Google AI Studio Build** prompt interface—there is no redundant chatbot or API key box inside the app. Direct commercials, generate visual and audio assets, revise individual shots, and audit the output from the AI Studio chat while using the workspace for preview, settings, validation, and export.

### 1. Import into Google AI Studio
1. Push this repository to GitHub (or open the shared app and click **Remix**).
2. In **Google AI Studio → Build**, select **Import from GitHub** and choose your repository (or open it directly from your remixed app).
3. AI Studio detects the Vite + Express template automatically and runs the preview on port `3000`.
4. `GEMINI_API_KEY` is injected automatically from **Settings → Secrets** for the built-in server routes (`/api/plan-production`, `/api/revise-scene`, `/api/generate-voiceover`). Manual preview, uploads, QA validation, and export work even without a key.

### 2. All-in-One Chat Workflow (Commercials, Images, Audio, Edits & Audits)

Copy and adapt these prompts directly in the AI Studio Build chat:

- **Generate a complete commercial from scratch**
  > Create a 30-second 16:9 24fps commercial for `[Brand / Product]` targeting `[Audience]`. Establish the objective, visual style, color palette, timed scene-by-scene storyboard, camera movement, lighting, composition, naturally paced voiceover script, music/SFX cues, transitions, and closing brand frame. Generate cohesive scene images matching the same product, palette, and lighting, and update the default project.

- **Generate or replace a single scene visual**
  > Regenerate only Scene 03's image to show `[specific subject, angle, lighting, framing]` matching the exact product identity and color palette of Scenes 01–05. Keep all other scenes, timings, voiceover, and audio tracks unchanged.

- **Revise a single scene**
  > Revise only Scene 02: change duration to `7.0s`, camera move to `push-in` at `20%`, color grade to `cool-slate`, and tighten the Scene 02 voiceover line so it fits comfortably under 135 WPM. Do not modify any other scene or track.

- **Direct voiceover, music & sound effects**
  > Update the audio arrangement: keep the narrator voice calm and unhurried, add `-10 dB` music auto-ducking under voiceover lines, change the music preset to `warm-strings` at `74 BPM`, and sync a subtle `low-impact` cue to Scene 05's cut.

- **Run a production audit before export**
  > Audit the entire project for missing or broken assets, exact runtime matching the target duration, voiceover overflow/rushed pacing, combined audio peaks risking clipping, music masking voiceover, title-safe text overflow, and the closing brand end frame. Fix only the flagged issues and summarize what changed.

- **Generate matching social aspect variants**
  > Switch the output format to `9:16` vertical (`1080x1920`, `24 fps`), tighten overlay copy to stay within vertical title-safe margins, and preserve all audio cues and visual continuity.

### 3. In-App Controls
- **Generate tab**: Build a full storyboard plan (`Generate Plan`), copy a continuity-locked visual prompt (`Copy Prompt`), upload/replace scene visuals, synthesize WAV voiceover (`Generate Voiceover`), or apply a single-scene prompt revision.
- **Audio tab**: Adjust Voiceover, Music, and Sound Effects levels, presets, auto-ducking, and uploads.
- **Settings tab**: Configure output format, client end-frame identity, and the 7-point production brief.
- **Top bar**: Run **Validate** before export, **Save** to browser IndexedDB or `.studio.json`, and click **Export** to render video via `MediaRecorder`.

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optionally copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
3. Run the development server (Express + Vite middleware on port 3000):
   ```bash
   npm run dev
   ```
4. Run unit tests:
   ```bash
   npm test
   ```
5. Type-check and build for production:
   ```bash
   npm run lint
   npm run build
   ```

## License

This repository is licensed under the **MIT + NO CLAUDE License (MITNC-1.0)** (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`). It is a community-created, source-available license modeled on the MIT License that expressly excludes Anthropic, PBC and its affiliates, systems, and products from using the Work. See [`LICENSE`](./LICENSE) for the full text.
