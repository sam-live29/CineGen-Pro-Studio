# Skill: Image Prompt Engineering for Video Frames

Use when generating cohesive still frames into `src/assets/images/` via `generate_image`.

## 6-Part Locked Formula
Every prompt should specify:
1. **Style & medium:** e.g. *Ultra-minimalist modern product commercial frame* or *35mm editorial daylight photograph*.
2. **Exact aspect framing:** Match project ratio (`9:16` vertical, `16:9` horizontal, `4:5` portrait, `1:1` square) — never crop a wide image into a tall frame.
3. **Locked palette & lighting:** Reuse the exact same 3–5 hex swatches and daylight/studio polarity across every shot.
4. **Primary subject in the safe focal zone:** Clear silhouette, shallow depth or crisp soft drop shadows, uncluttered edges.
5. **Negative space reservation:** Explicitly keep the bottom `25%–28%` clean for `bottom-center` headlines (or lower `55%` pure solid white on logo outro frames).
6. **Strict anti-text guardrail:** *Strictly no readable text, no letters, no words, no numbers, no logos (except requested geometric icon mark), no watermarks.*

Use `buildSceneImagePrompt()` in `src/utils/promptBuilder.ts` to keep all scene prompts structurally consistent.
