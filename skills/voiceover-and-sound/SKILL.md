# Skill: Voiceover, Music Ducking & Sound Design

Use whenever adding narration, music, or sound effects to a generated video.

## Default Policy: Clean Speech-Only
- By default, **only generate and play the spoken voiceover narration** (`voTrack.muted: false`, `musicTrack.muted: true`, `sfxTrack.muted: true`, `sfxCues: []`).
- Never add ticks, clicks, chimes, whooshes, or synthesized background pulses unless the user explicitly asks for music or sound effects.

## Voiceover Timing & Audio Polish Rules
- Target **120–135 words per minute** — never rush speech to cram an overloaded script.
- Budget roughly **1.8–2.5 words per second** for short spots (e.g., `2s` slot → 3–4 words max; `3s` slot → 5–7 words max).
- Use `POST /api/generate-voiceover` (`gemini-3.8-flash-lite-tts` on `v1beta`), which automatically trims dead silence, applies a gentle 12ms fade-in / 28ms fade-out to remove clicks/pinch sounds, and returns exact `durationSec`.
- Store `voiceover.source: 'tts'`, exact `actualDurationSec`, and keep `startOffsetSec + actualDurationSec <= scene.durationSec`.
- Playback and export automatically run speech through an 80Hz high-pass filter, 11kHz soft low-pass filter, soft dynamics compressor, and micro de-click envelopes.

## Music & SFX (Opt-In Only)
- Only unmute `musicTrack` (`gainDb: -12` to `-15`, `voTrack.duckingDb: -12`) or populate `sfxCues` when the user explicitly requests background music or sound effects.
- Available optional beds (`src/utils/audioEngine.ts`): `minimal-pulse`, `warm-strings`, `ambient-slate`, `tension-bed`, `bright-synth`, `lo-fi-warm`, `cinematic-boom`, `corporate-lift`.
- Available optional SFX kinds (warm softened envelopes): `soft-tick`, `whoosh`, `low-impact`, `chime`, `shutter`, `riser`, `pop-click`, `bell-ping`, `bass-drop`.
