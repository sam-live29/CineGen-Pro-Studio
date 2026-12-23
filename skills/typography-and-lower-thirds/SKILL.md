# Skill: Typography, Contrast & Lower Thirds

Use when setting `scene.overlay` headlines, sublines, eyebrows, URLs, and logo end frames.

## Contrast Polarity
- **Light / porcelain / white frames:** `tone: 'dark'`, `vignette: false` (`#0F172A` primary ink, `#475569` secondary ink).
- **Dark / moody / high-contrast photo frames:** `tone: 'light'`, `vignette: true` (`#ECEEF2` primary ink with soft drop shadow).

## Copy Length & Hierarchy
- **Eyebrow (optional):** 1–3 words uppercase (`NEW RELEASE`, `INTRODUCING`).
- **Headline:** 2–6 words max. `wrapCanvasLines()` wraps headlines cleanly to 2 lines — never cram full sentences into a headline.
- **Subline (optional):** 2–7 concise words supporting the headline (or CTA like `Join now` on the end frame).
- **URL line (end frame only):** Short clean domain (`opennews.app`, `brand.com`).

## End-Frame Layout
- Keep the generated icon/logo mark centered in the **upper-middle third (`25%–42%` height)** on `9:16`, leaving generous clean breathing room around `54%` height for `position: 'center'` with `showBrandMark: true`.
- If supplying `brand.logoDataUrl`, preview and MP4 export both preload and render it above the headline automatically.
