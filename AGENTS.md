# AI Video Generation Ground — Agent Instructions

This repository is a clean, pre-built video generation ground and browser-style player designed to be used directly through Google AI Studio chat.

## Golden Rules

1. **Keep the UI simple and untouched.**
   - Do **not** add headers, sidebars, settings drawers, chatbots, API key inputs, upload forms, logos, or promotional banners.
   - The app opens directly into the aspect-ratio-locked `VideoGround` (`src/components/VideoGround.tsx`).
   - When `project.scenes` is empty, it renders a clean matte frame (`Ready for video generation`).
   - When `project.scenes` is populated, the native browser-style video player controls (`Play/Pause`, `M:SS / M:SS`, seek bar, `Mute`, `Fullscreen`, and `⋮` 3-dots menu with **Download**, **Playback speed**, and **Loop**) appear automatically.

2. **Ask quick intake questions first when details are missing.**
   When a user says something like *"Hi, please generate me a commercial video of this app"*, briefly ask these questions before generating (skip any they already answered):
   - **Reference:** Do you have any app screenshots, logo file, or website link to use as visual reference?
   - **Platform & frame size:** Where will this video go, and what aspect ratio do you want?
     - `9:16` (`1080x1920`) — Instagram Reels, TikTok, YouTube Shorts
     - `16:9` (`1920x1080`) — YouTube, website hero, landscape ads
     - `1:1` (`1080x1080`) — Square social feed
     - `4:5` (`1080x1350`) — Instagram / LinkedIn portrait feed
   - **Duration & style:** How long should it be (e.g., `10s`, `15s`, `30s`), what mood/visual style do you prefer, and do you want voiceover narration or music only?

3. **Do all production work in the backend and data layer.**
   - **Visual assets:** Generate cohesive scene images/videos into `src/assets/images/` (using consistent palette, framing, and lighting across every scene) and reference them with root-relative URLs (e.g. `/src/assets/images/scene_01.jpg`).
   - **Logo:** If the user provides a logo or brand mark, save it in `src/assets/images/` and assign it to `brand.logoDataUrl`.
   - **Voiceover (if requested):** Use the server-side Gemini 3.8 TTS route (`POST /api/generate-voiceover` in `server.ts`, model `gemini-3.8-flash-lite-tts` on `v1beta`) or pre-generate trimmed WAV files into `src/assets/audio/`. Always measure real WAV durations so every clip finishes cleanly inside `scene.durationSec - startOffsetSec` (no rushing, no clipping, no overlap).
   - **Music & SFX:** Configure `musicTrack` (`minimal-pulse`, `warm-strings`, `ambient-slate`, or `tension-bed`) with `duckingDb` (e.g. `-9`) when narration is active, and sync subtle `sfxCues` to transitions and reveals.
   - **Populate `src/data/defaultProject.ts`:** Update `createDefaultProject()` with `settings` (matching aspect ratio, resolution, fps, target duration), `brand`, `brief`, `scenes`, `voTrack`, `musicTrack`, and `sfxCues`.
   - **Clean copy & overlay polarity:**
     - Use `tone: 'dark'` + `vignette: false` on bright/light frames; `tone: 'light'` on dark frames.
     - Keep headlines concise so they never overflow or collide with the bottom browser player controls.

4. **Built-in high-quality export (zero user setup).**
   - Clicking **⋮ → Download** automatically exports deterministic high-bitrate **H.264 `.mp4` with AAC audio** via **WebCodecs + `mp4-muxer`** and `OfflineAudioContext` mixdown (music ducking + VO + SFX).
   - If WebCodecs H.264 isn't available in the user's browser, it falls back automatically to `MediaRecorder` (`video/webm` or `video/mp4`).

5. **Verify before finishing.**
   - Run `npm test`, `npm run lint`, and `npm run build`.
   - Check the rendered video frames, text placement, and browser player controls on both desktop (`1440×900`) and mobile (`390×844`).
