# Styles and Formats

All style packs, platform presets, camera moves, transitions, and color grades are pre-installed under `src/data/` and `src/utils/exporter.ts`.

## 8 Platform Presets (`src/data/platformPresets.ts`)

| Preset | Aspect Ratio | Resolution | FPS | Recommended Use |
| --- | --- | --- | --- | --- |
| `instagram-reels` | `9:16` | `1080×1920` | `30` | Instagram Reels & Stories |
| `tiktok` | `9:16` | `1080×1920` | `30` | TikTok vertical feed |
| `youtube-shorts` | `9:16` | `1080×1920` | `30` | YouTube Shorts |
| `instagram-feed-portrait` | `4:5` | `1080×1350` | `30` | Portrait social feed |
| `instagram-feed-square` | `1:1` | `1080×1080` | `30` | Square feed / Meta |
| `linkedin-promo` | `4:5` | `1080×1350` | `30` | B2B / LinkedIn feed |
| `youtube-landscape` | `16:9` | `1920×1080` | `30` | YouTube & widescreen ads |
| `website-hero` | `16:9` | `1920×1080` | `60` | Smooth website hero loop |

You can preview any ratio directly via URL query string:

- `/?aspect=16:9`
- `/?aspect=9:16`
- `/?aspect=4:5`
- `/?aspect=1:1`

## 12 Video Style Packs (`src/data/videoStyles.ts`)

| Style ID | Visual Mood | Default Ink |
| --- | --- | --- |
| `clean-saas` | Bright porcelain studio UI, cobalt accents | Dark ink |
| `apple-minimal` | Sculpted matte dark hardware lighting | Light ink |
| `luxury-noir` | Deep obsidian contrast, letterbox, warm gold | Light ink |
| `editorial-warm` | Kodak 35mm warmth, subtle grain & bloom | Light ink |
| `kinetic-bold` | Fast high-contrast social punch | Light ink |
| `cyber-neon` | Cool slate with electric teal edge light | Light ink |
| `organic-cafe` | Sunlit morning tones and warm pastel air | Dark ink |
| `fintech-trust` | Clean slate and emerald clarity | Dark ink |
| `creator-vlog` | Bright conversational social pacing | Light ink |
| `fashion-lookbook` | High-contrast monochrome cinema | Light ink |
| `event-teaser` | Theatrical tension and dramatic framing | Light ink |
| `explainer-calm` | Airy pastel diagram-style legibility | Dark ink |

## Built-In Motion & Visual Controls

- **10 Camera Moves:** `static`, `push-in`, `pull-out`, `pan-left`, `pan-right`, `tilt-up`, `tilt-down`, `zoom-drift`, `ken-burns-tl`, `ken-burns-br`
- **9 Transitions:** `cut`, `cross-dissolve`, `dip-black`, `dip-white`, `slide-left`, `slide-right`, `slide-up`, `zoom-cut`, `iris-fade`
- **10 Color Grades:** `neutral-film`, `noir-contrast`, `warm-tungsten`, `cool-slate`, `desaturated-editorial`, `pastel-airy`, `golden-hour`, `cyber-teal`, `monochrome-film`, `vivid-social`
- **5 Text Animations:** `fade-rise`, `pop-scale`, `slide-left`, `type-reveal`, `blur-in` (with automatic multi-line word wrapping so headlines never stretch horizontally)
- **Film Finishing (`settings.filmFinish`):** optional `grain`, `letterbox`, and `warmBloom`

### Installed AI Skills (`skills/`)

- `app-commercial` · `social-reels` · `luxury-brand-film` · `kinetic-explainer`
- `documentary-and-story` · `voiceover-and-sound` · `storyboard-continuity` · `platform-safe-zones`
