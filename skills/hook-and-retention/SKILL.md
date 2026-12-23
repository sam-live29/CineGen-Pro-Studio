# Skill: Hook, Pacing & Retention

Use when structuring the opening beat and cut rhythm for short-form social ads, launches, or reels (`10s`–`60s`).

## First 2 Seconds (The Scroll-Stopper)
- Open immediately on a clear, high-contrast focal subject (`transitionIn: 'cut'`) — never fade in from black on frame 0.
- Pair the opening image with **1 punchy headline (2–5 words max)** that states the core payoff even with sound muted.
- Begin subtle camera movement on frame 0 (`tilt-up`, `push-in`, or `pan-right`) so the opening feels alive right away.

## Recommended Beat Counts by Duration
| Total Duration | Scenes | Avg Beat Length | Typical Arc |
| --- | --- | --- | --- |
| `10s` | `4–5` | `2.0s–2.5s` | Hook → 2–3 proof beats → Logo outro |
| `15s` | `5–6` | `2.5s–3.0s` | Hook → Problem → 2–3 features → CTA outro |
| `30s` | `6–8` | `3.5s–4.5s` | Hook → Context → 3–4 proof beats → Outcome → CTA outro |
| `60s` | `9–12` | `4.5s–6.0s` | Story open → Setup → Demo arc → Social proof → Outro |

## Motion & Pattern Interrupts
- Alternate complementary camera moves (`suggestCameraSequence()` in `src/utils/promptBuilder.ts`) instead of repeating the same zoom on consecutive scenes.
- Hold the final logo/CTA end frame `static` for at least `1.8s–2.5s` so viewers can read and act.
- Keep `transitionDurationSec` tight on fast spots (`0.24s–0.35s` for `10s–15s`; `0.4s–0.55s` for `30s+`).
