# Skill: Script-to-Storyboard Planner

Use when converting a raw brief, paragraph, bullet list, or voiceover script into an exact timed storyboard.

## Step-by-Step Conversion
1. **Lock format & target duration** first (`aspectRatio`, `resolution`, `frameRate`, `targetDurationSec`).
2. **Split the script into single-idea visual beats** (1 core message per scene; 2–5 words of on-screen text per beat).
3. **Budget duration using `allocateSceneDurations()`** from `src/utils/promptBuilder.ts` so scene durations snap to exact frame boundaries and sum strictly to `targetDurationSec`.
4. **Check narration timing using `estimateSpeechDurationSec()`** before generating TTS — target `120–135 WPM` so `startOffsetSec + actualDurationSec <= scene.durationSec`.
5. **Assign non-repeating camera moves** via `suggestCameraSequence(sceneCount, true)`.
6. **Lock visual continuity** (1 lighting polarity, 3–5 hex colors, consistent backdrop/lens language) across every image prompt using `buildSceneImagePrompt()`.
7. **Default audio to speech-only** (`voTrack.muted: false`, `musicTrack.muted: true`, `sfxTrack.muted: true`, `sfxCues: []`) unless music or SFX are explicitly requested.
