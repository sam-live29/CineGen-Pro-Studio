# Production Studio

A clean, unbranded, aspect-ratio-locked video generation ground built for prompt-driven video production inside Google AI Studio. Shipped empty—with no sample videos, no bloated UI, and high-quality MP4 export ready under the hood.

## How It Works

1. **Open or remix this app in Google AI Studio.**
2. **Ask in chat:** *"Hi, please generate me a commercial video of this app."*
3. **Share quick details when asked:**
   - Screenshots, logo, or website link (optional reference)
   - Target platform and frame size (`9:16` for Instagram Reels / TikTok / Shorts, `16:9` for YouTube / web, `1:1` or `4:5` for feeds)
   - Duration, visual mood, and voiceover vs. music-only preference
4. **Preview & download like a normal browser video:**
   - When scenes are loaded, standard browser-style controls appear (`Play/Pause`, `M:SS / M:SS`, seek bar, `Mute`, `Fullscreen`, and `⋮` 3-dots menu with **Download**, **Playback speed**, and **Loop**).
   - Clicking **⋮ → Download** renders a high-bitrate **H.264 `.mp4` with AAC audio** offline using WebCodecs + `mp4-muxer` (with automatic `MediaRecorder` fallback when WebCodecs isn't available).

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

The stage computes the exact largest `width × height` inside its container using `ResizeObserver` and `computeFittedStageRect()` (`src/utils/stageFit.ts`). It never stretches, squashes, or bends inside sidebars, short iframes, desktop browsers, or mobile phones.

Preview or embed any frame size via query string:

- `/?aspect=16:9` (default landscape)
- `/?aspect=9:16` (Instagram Reels, TikTok, Shorts)
- `/?aspect=1:1` (square feed)
- `/?aspect=4:5` (portrait feed)

Keyboard shortcuts: `Space` / `K` to play or pause, `M` to mute, `F` for fullscreen.

## Backend Capabilities Ready Out of the Box

- **AI workflow instructions:** `AGENTS.md` guides AI assistants to ask intake questions first and work purely in the backend/data layer without adding UI clutter.
- **High-quality MP4 export:** `mp4-muxer` + WebCodecs (`src/utils/exporter.ts`) with offline stereo audio mixing via `OfflineAudioContext` (`src/utils/audioEngine.ts`), plus automatic `MediaRecorder` fallback.
- **Server-side Gemini routes (`server.ts`):**
  - `POST /api/plan-production` — structured storyboard & timing plan
  - `POST /api/revise-scene` — surgical single-scene updates
  - `POST /api/generate-voiceover` — natural TTS narration (`gemini-3.8-flash-lite-tts` on `v1beta`)

## Structure

```text
├── AGENTS.md                      # AI intake & backend-only video generation guide
├── docs/                          # Grouped responsive stage screenshots
├── server.ts                      # Express server + Gemini planning & TTS routes
├── src/
│   ├── App.tsx                    # VideoGround host, playback clock, speed/loop/download
│   ├── index.css                  # Matte dark canvas & native scrubber styling
│   ├── components/
│   │   └── VideoGround.tsx        # Aspect-ratio-locked frame & browser-style player
│   ├── data/
│   │   └── defaultProject.ts      # Empty stage template (AI populates generated videos here)
│   ├── types/studio.ts            # Shared video, scene, brand, and audio types
│   └── utils/
│       ├── stageFit.ts            # Exact aspect-ratio containment math
│       ├── timecode.ts            # SMPTE & M:SS clock formatters, duration helpers
│       ├── audioEngine.ts         # Real-time scheduler + offline audio mixdown renderer
│       ├── exporter.ts            # Canvas compositor + WebCodecs MP4 (mp4-muxer) & fallback
│       └── studio.test.ts         # Unit tests
├── LICENSE                        # MIT License
└── README.md
```

## Development

```bash
npm install
npm run dev      # Express + Vite server on port 3000
npm test         # Run unit tests
npm run lint     # Type-check with TypeScript
npm run build    # Build for production
```

## License

Licensed under the [MIT License](./LICENSE).
