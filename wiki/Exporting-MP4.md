# Exporting MP4

When your video is ready, open the **⋮** menu in the bottom-right corner of the player and click **Download**.

## Output Specs

Production Studio renders offline using **WebCodecs + `mp4-muxer`** and `OfflineAudioContext`:

- **Container:** Standard `.mp4` with `fastStart` (`moov` atom at the start for instant playback in browsers, phones, QuickTime, Windows Media Player, VLC, Instagram, and TikTok)
- **Video:** H.264 (`avc` format, Main/High Level 4.2 for `1080×1920` / `1920×1080` at **8.5 Mbps**, or Level 3.1 at **5.0 Mbps** for 720p)
- **Audio:** Stereo AAC-LC at **48 kHz · 192 kbps** (`1024`-sample frames)
- **Rendering quality:** High-quality canvas smoothing (`imageSmoothingQuality = 'high'`), silky cubic-cosine camera easing, continuous outgoing-scene motion through transitions, and word-wrapped typography
- **Stability:** Encoder queue backpressure waits for frames/audio chunks to drain so large renders do not exhaust tab memory and crash the browser

If a browser does not support WebCodecs H.264 encoding, the exporter falls back automatically to `MediaRecorder` with safe stream cleanup.

## Player Controls & Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` or `K` | Play / Pause |
| `M` | Mute / Unmute |
| `F` | Toggle Fullscreen |

The **⋮** menu also includes **Playback speed** (`0.5×`–`2×`) and **Loop**.

## Troubleshooting

- **Exported file won't play in QuickTime or mobile Photos:** Use a Chromium-based browser (Chrome / Edge / Arc) so WebCodecs exports standard H.264/AAC `.mp4` instead of falling back to `.webm`.
- **Download didn't trigger inside an embedded preview:** Ensure pop-ups/downloads are allowed in your browser bar for the preview frame, or open the app in a full browser tab before clicking **Download**.
- **No audio in the exported video:** Make sure the player isn't muted (`M` / speaker icon) before exporting, and verify scenes have synthesized WAV clips wired to `voiceover.audioUrl`.
