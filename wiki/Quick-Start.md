# Quick Start

## 1. Open in Google AI Studio

Import or remix this repository in **Google AI Studio**. When it opens, you will see a clean dark matte frame reading:

> `16:9 · 1920×1080 · 30 fps`  
> `Ready for video generation`

That empty stage is intentional — no sample video is included by default.

## 2. Describe Your Video in Chat

Tell the assistant what you want to create. Include as much of the following as you have:

- **Visual reference:** App screenshots, logo file, or website link (optional)
- **Platform / aspect ratio:** `9:16` (Reels / TikTok / Shorts), `16:9` (YouTube / web), `4:5` (portrait feed), or `1:1` (square feed)
- **Duration:** e.g. `10s`, `15s`, or `30s`
- **Scene list / on-screen text:** What happens in each beat
- **Voiceover script:** Exact narration words (optional)
- **Style & audio:** Mood/style, and whether you want **speech only** (default) or background music/SFX

## 3. Preview and Export

Once scenes are generated:

1. Press **Play** (or `Space` / `K`) to review visuals, pacing, and audio.
2. Open the **⋮** menu at the bottom right of the player to adjust **Playback speed**, toggle **Loop**, or click **Download** to save an `.mp4`.

## Local / Development Commands

```bash
npm install      # Install dependencies
npm run dev      # Start Express + Vite server on port 3000
npm test         # Run unit tests
npm run lint     # Type-check with TypeScript
npm run build    # Build production bundle
```

### Environment Variables

Copy `.env.example` to `.env` if running voiceover or server planning routes:

```env
GEMINI_API_KEY=your_key_here
PORT=3000
```

> Playback, animations, color grading, and MP4 export all work in the browser without needing extra paid tokens. `GEMINI_API_KEY` is only used by the server routes (`/api/plan-production`, `/api/revise-scene`, and `/api/generate-voiceover`).
