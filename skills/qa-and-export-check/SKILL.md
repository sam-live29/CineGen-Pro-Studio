# Skill: QA & Export Preflight Check

Use after populating `src/data/defaultProject.ts` and before handing the finished video back to the user.

## Verification Checklist
1. **Run automated tools:**
   - `npm run tool:check` — verifies referenced media files exist on disk, scene durations sum exactly to `targetDurationSec`, voiceover WAVs fit inside each scene, and production validation reports 0 errors.
   - `npm test` — unit tests pass.
   - `npm run lint` — zero TypeScript errors.
   - `npm run build` — production bundle compiles and copies `src/assets/` into `dist/src/assets/`.
2. **Verify audio hygiene:**
   - Confirm default stays **speech-only** unless the user asked for music or SFX.
   - Trim silence and apply de-click fades on every narration WAV via `POST /api/generate-voiceover` or `npm run tool:trim-wav`.
3. **Verify MP4 export readiness:**
   - Ensure `encW`/`encH` match standard even resolutions (`1080×1920`, `1920×1080`, `1080×1350`, `1080×1080`).
   - Confirm `src/utils/exporter.ts` uses WebCodecs H.264 (`avc` format, Main/High Level 4.2) + `192 kbps` stereo AAC-LC (`1024`-sample frames) with queue backpressure and `fastStart: 'in-memory'`.
4. **Verify aspect-ratio rendering:** Check stage lock across desktop (`1440×900`) and mobile (`390×844`).
