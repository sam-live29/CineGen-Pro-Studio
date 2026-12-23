# Audio and Voiceover

## Speech-Only Default

By default, Production Studio keeps audio strictly **speech-only**:

- `voTrack.muted = false` (spoken narration enabled)
- `musicTrack.muted = true` (no background synth pulses unless you ask)
- `sfxTrack.muted = true` and `sfxCues = []` (no ticks, chimes, clicks, or pinch sounds unless you ask)

## Clean Audio Pipeline (Zero Clicks or Pinch Sounds)

1. **Server-side WAV cleanup (`POST /api/generate-voiceover`):**
   - Uses `gemini-3.8-flash-lite-tts` on `v1beta`.
   - Automatically trims leading and trailing dead silence (keeping a short natural tail).
   - Applies a gentle **12 ms fade-in** and **28 ms fade-out** to remove waveform edge clicks.
   - Returns the cleaned PCM `.wav` and exact measured `durationSec`.
2. **Broadcast speech processing (`src/utils/audioEngine.ts`):**
   - **80 Hz high-pass filter** removes low rumble and plosive thumps.
   - **11 kHz soft low-pass filter** tames harsh metallic sibilance and pinching.
   - **Soft dynamics compressor** prevents clipping and keeps volume balanced.
   - **Micro de-click gain envelopes** protect every play, seek, pause, and offline export cut.

## Optional Music and SFX

If you explicitly ask for music or sound effects in chat, the engine includes:

- **8 Optional Music Beds:** `minimal-pulse`, `warm-strings`, `ambient-slate`, `tension-bed`, `bright-synth`, `lo-fi-warm`, `cinematic-boom`, `corporate-lift` (with automatic voiceover ducking)
- **9 Optional SFX Kinds:** `soft-tick`, `whoosh`, `low-impact`, `chime`, `shutter`, `riser`, `pop-click`, `bell-ping`, `bass-drop` (tuned with softer envelopes and lower-frequency warmth)

## Pacing Guidelines

- Target **120–135 words per minute** (`1.8–2.5` words per second).
- Keep `startOffsetSec + actualDurationSec <= scene.durationSec` so narration finishes cleanly before each scene transition.
- Available voices: `Kore` (default), `Charon`, `Puck`, `Fenrir`, `Zephyr`.
