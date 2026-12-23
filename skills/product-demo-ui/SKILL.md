# Skill: Product Demo & UI Framing

Use when showcasing apps, websites, SaaS dashboards, mobile interfaces, or software workflows.

## Visual Purity Rules
- Never ask image generation to render dense readable paragraphs or tiny UI copy — it produces garbled text. Describe **clean abstract skeleton bars, icon accents, rounded UI cards, and crisp photography thumbnails**, then place real sharp headlines using the canvas `overlay`.
- Use bright seamless porcelain backdrops (`#F6F8FB` or `#FFFFFF`) with `overlay.tone: 'dark'` and `vignette: false` for modern clean SaaS/app demos.
- Use deep charcoal matte studio backdrops (`#0A0B0D` or `#111318`) with `overlay.tone: 'light'` and subtle rim light for dark-mode/developer tools.

## Framing & Negative Space
- For `9:16` vertical ads, position floating UI cards or device frames inside the **upper 68%** of the canvas so the lower third stays completely clean for crisp captions.
- For `16:9` widescreen demos, offset hero UI slightly right when using `left-third` / `end-frame-left`, or keep centered with clean lower 20% clearance for `bottom-center` captions.
- Reuse the exact same brand accent hex (`brand.accentHex`) and corner radius language across every generated card and icon.
