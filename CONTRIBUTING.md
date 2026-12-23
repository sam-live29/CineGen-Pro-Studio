# Contributing Guide

Thank you for helping keep this video generation ground clean, fast, and effortless for everyone. Before making any change or submitting a contribution, you must follow all terms below.

## Mandatory Contribution Rules

### 1. Build & Contribute Through Google AI Studio Only
- All building, editing, testing, and contributions to this repository **must** be performed exclusively inside **Google AI Studio**.
- Contributing from any other platform, external IDE, desktop editor, or third-party AI coding tool is **not allowed**.
- Do not copy code generated outside Google AI Studio into this repository.

### 2. No Anthropic / Claude (`MITNC-1.0`)
- This project is licensed under the **[MIT + NO CLAUDE License (MITNC-1.0)](./LICENSE)**.
- Do not paste, upload, process, or generate any part of this repository using Anthropic or Claude tools, models, or agents.

### 3. Keep It Lightweight — No Bloat or Heavy UI Changes
- **No heavy bloat:** Do not add unnecessary libraries, large sample assets, telemetry, or complex configuration layers.
- **No heavy UI changes:** Do not add headers, sidebars, toolbars, settings drawers, dashboards, chatbots, API key prompts, logos, or promotional banners.
- **Keep it clean for users:** The app must open straight to the simple, aspect-ratio-locked video generation stage and standard browser-style player so users can focus purely on what they build and generate.
- Add new capabilities under the hood (skills, presets, rendering/audio improvements) rather than cluttering the interface.

### 4. Stay Compatible With Zero-Setup Usage
- Keep the default shipped stage empty (`scenes: []`) with no sample videos bundled.
- Preserve responsive aspect-ratio locking (`16:9`, `9:16`, `1:1`, `4:5`) across desktop, mobile, and embedded iframes.
- Preserve one-click browser-style MP4 download (`⋮ → Download`).

## Contribution Checklist (Inside Google AI Studio)

1. Open or remix this project inside **Google AI Studio**.
2. Make focused, minimal changes that honor the rules above.
3. Verify inside Google AI Studio:
   - `npm test` passes
   - `npm run lint` passes
   - `npm run build` succeeds
   - Desktop and mobile views remain clean, minimal, and free of console errors
4. Submit your contribution along with a brief plain-language summary confirming:
   - Built solely in Google AI Studio
   - No Anthropic/Claude tools used
   - Lightweight with no heavy UI changes or bloat

By contributing, you agree to abide by the [Code of Conduct](./CODE_OF_CONDUCT.md) and license your contribution under [MITNC-1.0](./LICENSE).
