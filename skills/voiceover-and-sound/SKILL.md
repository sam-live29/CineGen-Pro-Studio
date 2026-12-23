# Skill: Voiceover, Music Ducking & Sound Design

Use whenever adding narration, music, or sound effects to a generated video.

## Voiceover Timing Rules (Critical)
- Target **120–135 words per minute** — never rush speech to cram an overloaded script.
- Budget roughly **1.8–2.5 words per second** for short spots (e.g., `2s` slot → 3–4 words max; `3s` slot → 5–7 words max).
- Use `POST /api/generate-voiceover` (`gemini-3.8-flash-lite-tts` on `v1beta`) to generate real WAV narration clips into `src/assets/audio/`.
- Always trim leading/trailing silence (keeping ~45ms natural tail) and **measure exact WAV duration** so `startOffsetSec + actualDurationSec <= scene.durationSec`.
- Set `voiceover.source: 'tts'`, store `actualDurationSec`, and unmute `voTrack` (`muted: false`).

## Music & Ducking
- Available built-in beds (`src/utils/audioEngine.ts`): `minimal-pulse`, `warm-strings`, `ambient-slate`, `tension-bed`, `bright-synth`, `lo-fi-warm`, `cinematic-boom`, `corporate-lift`.
- Keep `voTrack.gainDb` around `0 dB`, `musicTrack.gainDb` around `-10` to `-13 dB`, and `voTrack.duckingDb` at `-9 dB` so speech is always effortless to understand above music.
- Always apply `fadeInSec` (`0.25–0.5s`) and `fadeOutSec` (`0.8–1.5s`).

## SFX Sync
- Available kinds: `soft-tick`, `whoosh`, `low-impact`, `chime`, `shutter`, `riser`, `pop-click`, `bell-ping`, `bass-drop`.
- Place `whoosh` / `riser` slightly before cuts (`transitionTime - 0.1s`), `soft-tick` / `pop-click` on card reveals, and `chime` / `bell-ping` / `bass-drop` on logo end-frames.
