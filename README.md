# Production Studio

A minimal, unbranded, aspect-ratio-locked video generation ground. No headers, no settings drawers, no audio/video control panels, and no sample media—just a clean, dynamic stage ready to render generated videos on any screen, website, or custom iframe without stretching or distortion.

## Screenshots

### Desktop & Custom Iframe (`16:9`)

| Desktop (`1440×900`) | Short Custom Iframe (`1280×420`) |
| --- | --- |
| ![Desktop 16:9 stage](docs/desktop-16x9.png) | ![Constrained short iframe 16:9 stage](docs/iframe-wide-16x9.png) |

### Vertical (`9:16`) & Mobile (`390×844`)

| Desktop Vertical (`9:16`) | Mobile (`16:9`) | Mobile Vertical (`9:16`) |
| --- | --- | --- |
| ![Desktop 9:16 stage](docs/desktop-9x16.png) | ![Mobile 16:9 stage](docs/mobile-16x9.png) | ![Mobile 9:16 stage](docs/mobile-9x16.png) |

## For AI Agents & Google AI Studio

This app is already built as a pure video display and generation ground.

- **Do not rebuild the app or add settings, audio, video, inspector, or toolbar panels.**
- **Populate `src/data/defaultProject.ts`** (`createDefaultProject()`) with generated `scenes`, `settings`, `brand`, `brief`, `voTrack`, `musicTrack`, and `sfxCues`.
- Save generated images or videos inside `src/assets/` and reference them with root-relative paths (e.g. `/src/assets/images/scene_01.jpg`).
- Existing rendering, audio mixing, and Gemini server routes stay ready under the hood (`src/utils/exporter.ts`, `src/utils/audioEngine.ts`, `server.ts`).

## Dynamic Aspect-Ratio Locking

The stage computes the largest exact `width × height` that fits inside its container using `ResizeObserver` and `computeFittedStageRect()` (`src/utils/stageFit.ts`). Whether embedded inside a narrow sidebar, a short iframe, a desktop browser, or a mobile device, the frame preserves its exact ratio (`16:9`, `9:16`, `1:1`, or `4:5`) without stretching, squashing, or bending.

You can preview or embed any ratio via query string:

- `/?aspect=16:9` (default landscape)
- `/?aspect=9:16` (vertical)
- `/?aspect=1:1` (square)
- `/?aspect=4:5` (portrait)

When scenes are populated, clicking the frame toggles playback and a minimal floating playback bar appears inside the bottom edge of the frame (never adding external height that could compress the aspect ratio). Keyboard shortcuts: `Space` to play/pause and `M` to mute.

## Structure

```text
├── docs/                          # Grouped real screenshots (desktop, iframe, vertical, mobile)
├── server.ts                      # Express server + optional @google/genai routes
├── src/
│   ├── App.tsx                    # Mounts the pure VideoGround stage + playback state
│   ├── index.css                  # Minimal dark matte canvas styles
│   ├── components/
│   │   └── VideoGround.tsx        # Dynamic aspect-ratio-locked frame & floating playback bar
│   ├── data/
│   │   └── defaultProject.ts      # Empty project feed (populate generated videos here)
│   ├── types/studio.ts            # Shared video, scene, and audio types
│   └── utils/
│       ├── stageFit.ts            # Pure aspect-ratio containment & URL aspect resolver
│       ├── timecode.ts            # Timecode, resolution presets, and duration math
│       ├── audioEngine.ts         # Web Audio scheduler for VO, music, and SFX
│       ├── exporter.ts            # Canvas 2D compositor & MediaRecorder exporter
│       └── studio.test.ts         # Unit tests including dynamic stage fitting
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
