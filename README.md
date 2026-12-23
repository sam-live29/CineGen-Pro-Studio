# Production Studio

A clean, unbranded, zero-setup video generation ground built for prompt-driven video production inside Google AI Studio. Shipped empty—with no sample videos, no bloated UI, speech-only audio by default, and a full library of **built-in skills, styles, transitions, color grades, optional audio beds/SFX presets, and MP4 export** ready under the hood.

> **Documentation:** Browse the **[Production Studio Wiki](./wiki/Home.md)** for [Quick Start](./wiki/Quick-Start.md), [Prompting Guide](./wiki/Prompting-Guide.md), [Styles & Formats](./wiki/Styles-and-Formats.md), [Audio & Voiceover](./wiki/Audio-and-Voiceover.md), [Exporting MP4](./wiki/Exporting-MP4.md), and [Publishing to GitHub Wiki](./wiki/Publishing-to-GitHub-Wiki.md).

## How It Works

1. **Open or remix this app in Google AI Studio.**
2. **Ask in chat:** *"Hi, please generate me a commercial video of this app."*
3. **Share quick details when asked:**
   - Screenshots, logo, or website link (optional reference)
   - Target platform and frame size (`9:16` for Instagram Reels / TikTok / Shorts, `16:9` for YouTube / web, `4:5` or `1:1` for feeds)
   - Duration, mood/style, and voiceover vs. music-only preference
4. **Preview & download like a normal browser video:**
   - When scenes are loaded, standard browser-style controls appear (`Play/Pause`, `M:SS / M:SS`, seek bar, `Mute`, `Fullscreen`, and `⋮` 3-dots menu with **Download**, **Playback speed**, and **Loop**).
   - Clicking **⋮ → Download** renders a high-bitrate **H.264 `.mp4` with AAC audio** offline using WebCodecs + `mp4-muxer` (with automatic `MediaRecorder` fallback when WebCodecs isn't available).

## What's Already Installed (Zero Setup)

### 18 Built-In AI Video Skills (`skills/`)
- `app-commercial` — App, SaaS & product launch commercials
- `social-reels` — Vertical `9:16` Instagram Reels, TikTok & YouTube Shorts
- `luxury-brand-film` — Luxury, watch, fragrance & flagship hardware films
- `kinetic-explainer` — Tutorials, explainers, changelogs & B2B promos
- `documentary-and-story` — Founder stories, cafe/lifestyle & warm 35mm lookbooks
- `voiceover-and-sound` — Speech-only default, WAV timing & optional music/SFX rules
- `storyboard-continuity` — 7-point visual continuity & palette locking checklist
- `platform-safe-zones` — Exact margins for every social & web video format
- `hook-and-retention` — First-2-second scroll-stoppers & duration beat counts
- `product-demo-ui` — Clean app/SaaS UI framing without garbled text
- `typography-and-lower-thirds` — Contrast polarity, word wrap & end-frame layout
- `script-to-storyboard` — Converting raw scripts/tables into exact timed scenes
- `image-prompt-engineering` — Locked-palette, negative-space image prompt formula
- `qa-and-export-check` — Preflight asset, audio & MP4 export verification
- `cinematic-lighting` — Lighting setups, color temperature & continuity
- `shot-composition` — Shot scales, framing rules & depth layering
- `genre-templates` — 20 commercial & film genre beat blueprints
- `narrative-structure` — PAS, AIDA, Before-After-Bridge & 5-stage arc rules
- `VERIFIED-SOURCES.md` — License & compatibility audit log for external video skill repos

### Built-In Helping Tools (`src/utils/promptBuilder.ts`, `src/utils/recipeCatalog.ts`, `scripts/`)
- `recipeCatalog.ts` — **1,056 searchable executable video recipes** (`12 styles × 8 platforms × 11 genre arcs`, zero bloat)
- `npm run tool:check` — Validates `defaultProject.ts`, checks local images/WAVs on disk, verifies narration fit, and reports errors
- `npm run tool:trim-wav -- <file.wav>` — Trims silence and applies micro de-click fade-in/out to 16-bit PCM WAV narration clips
- `promptBuilder.ts` — Prompt builder, speech duration estimator, exact frame-snapped duration splitter, camera sequence helper, and `.srt` / `.vtt` caption exporter

### 12 Video Generation Style Packs (`src/data/videoStyles.ts`)
- `clean-saas` · `apple-minimal` · `luxury-noir` · `editorial-warm`
- `kinetic-bold` · `cyber-neon` · `organic-cafe` · `fintech-trust`
- `creator-vlog` · `fashion-lookbook` · `event-teaser` · `explainer-calm`

### 8 Platform Presets (`src/data/platformPresets.ts`)
- Instagram Reels (`9:16`) · TikTok (`9:16`) · YouTube Shorts (`9:16`)
- Instagram Portrait (`4:5`) · Square Feed (`1:1`) · LinkedIn Promo (`4:5`)
- YouTube Landscape (`16:9`) · Website Hero Loop (`16:9 · 60fps`)

### Built-In Rendering & Audio Engine
- **10 Color Grades:** neutral-film, noir-contrast, warm-tungsten, cool-slate, desaturated-editorial, pastel-airy, golden-hour, cyber-teal, monochrome-film, vivid-social
- **10 Camera Moves:** static, push-in, pull-out, pan-left, pan-right, tilt-up, tilt-down, zoom-drift, ken-burns-tl, ken-burns-br
- **9 Transitions:** cut, cross-dissolve, dip-black, dip-white, slide-left, slide-right, slide-up, zoom-cut, iris-fade
- **5 Text Animations:** fade-rise, pop-scale, slide-left, type-reveal, blur-in (plus optional eyebrow label & brand logo image)
- **Film Finishing Passes:** optional organic grain, cinema letterbox bars, and warm sunlit bloom
- **8 Optional Synthesized Music Beds (muted by default):** minimal-pulse, warm-strings, ambient-slate, tension-bed, bright-synth, lo-fi-warm, cinematic-boom, corporate-lift
- **9 Optional Synced SFX Kinds (muted by default):** soft-tick, whoosh, low-impact, chime, shutter, riser, pop-click, bell-ping, bass-drop
- **Server-Side Gemini Routes (`server.ts`):** `/api/plan-production`, `/api/revise-scene`, `/api/generate-voiceover` (clean trimmed speech WAV)

## Screenshots (Empty Stage)

### Desktop & Custom Iframe (`16:9`)

| Desktop (`1440×900`) | Short Custom Iframe (`1280×420`) |
| --- | --- |
| ![Desktop 16:9 stage](docs/desktop-16x9.png) | ![Constrained short iframe 16:9 stage](docs/iframe-wide-16x9.png) |

### Vertical (`9:16`) & Mobile (`390×844`)

| Desktop Vertical (`9:16`) | Mobile (`16:9`) | Mobile Vertical (`9:16`) |
| --- | --- | --- |
| ![Desktop 9:16 stage](docs/desktop-9x16.png) | ![Mobile 16:9 stage](docs/mobile-16x9.png) | ![Mobile 9:16 stage](docs/mobile-9x16.png) |

## Dynamic Aspect-Ratio Locking

Preview or embed any frame size via query string:

- `/?aspect=16:9` (default landscape)
- `/?aspect=9:16` (Instagram Reels, TikTok, Shorts)
- `/?aspect=1:1` (square feed)
- `/?aspect=4:5` (portrait feed)

Keyboard shortcuts: `Space` / `K` to play or pause, `M` to mute, `F` for fullscreen.

## Development

```bash
npm install
npm run dev      # Express + Vite server on port 3000
npm test              # Run unit tests
npm run tool:check    # Preflight project & asset check
npm run tool:trim-wav # Trim silence & de-click a WAV clip
npm run lint          # Type-check with TypeScript
npm run build         # Build for production
```

## License & Contribution Terms

- **License:** **[MITNC-1.0](./MITNC-1.0)** (MIT + NO CLAUDE; modeled on MIT, explicitly excluding Anthropic and Claude).
- **Contributing:** See **[CONTRIBUTING.md](./CONTRIBUTING.md)**. Builders must build and contribute exclusively through **Google AI Studio** (no other platform or IDE is allowed), keep the project **lightweight** with no heavy bloat or heavy UI changes, and keep the interface clean so users can focus on what they build.
- **Code of Conduct:** See **[CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)**.
