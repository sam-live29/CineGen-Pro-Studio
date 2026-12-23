import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared text/planning Gemini client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta audio client for Gemini 3.8 TTS
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const app = express();
app.use(express.json({ limit: '6mb' }));

function requireApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in this environment. You can still edit, upload media, and export manually.',
    });
    return false;
  }
  return true;
}

function handleGeminiError(err: unknown, res: express.Response, context: string) {
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  const statusMatch = /429|RESOURCE_EXHAUSTED/i.test(message)
    ? 429
    : /403|PERMISSION_DENIED/i.test(message)
      ? 403
      : /404|NOT_FOUND/i.test(message)
        ? 404
        : 500;
  res.status(statusMatch).json({ error: `${context}: ${message}` });
}

// 1. Direct a full 7-part audiovisual production plan & timed storyboard
app.post('/api/plan-production', async (req, res) => {
  if (!requireApiKey(res)) return;
  const { prompt, durationSec = 30, aspectRatio = '16:9', brandName = '' } = req.body ?? {};
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ error: 'A production prompt is required.' });
    return;
  }

  const targetDur = Math.max(10, Math.min(120, Number(durationSec) || 30));

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'You are a senior commercial film director and supervising editor. Treat every video request as a directed audiovisual production, not a slideshow. Maintain strict visual continuity across scenes (consistent product identity, color palette, lens language, lighting motif). Write natural, unhurried voiceover scripts at roughly 120-135 words per minute so each line fits comfortably inside its exact scene duration with breathing room. Ensure total scene durations sum exactly to targetDurationSec. Never use hype, clichés, or fake buzzwords.',
      input: `Direct a ${targetDur}-second (${aspectRatio}) commercial production. Brand: "${brandName || 'Infer from brief'}". Brief: ${prompt.trim()}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            projectName: { type: 'string' },
            brandName: { type: 'string' },
            productLine: { type: 'string' },
            accentHex: { type: 'string' },
            palette: { type: 'array', items: { type: 'string' } },
            brief: {
              type: 'object',
              properties: {
                objective: { type: 'string' },
                audience: { type: 'string' },
                visualStyle: { type: 'string' },
                musicDirection: { type: 'string' },
                soundDirection: { type: 'string' },
                transitionStrategy: { type: 'string' },
                endFrameNote: { type: 'string' },
              },
              required: [
                'objective',
                'audience',
                'visualStyle',
                'musicDirection',
                'soundDirection',
                'transitionStrategy',
                'endFrameNote',
              ],
            },
            musicPreset: {
              type: 'string',
              enum: [
                'minimal-pulse',
                'warm-strings',
                'ambient-slate',
                'tension-bed',
                'bright-synth',
                'lo-fi-warm',
                'cinematic-boom',
                'corporate-lift',
              ],
            },
            musicBpm: { type: 'number' },
            voStyle: { type: 'string' },
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  durationSec: { type: 'number' },
                  cameraMove: {
                    type: 'string',
                    enum: [
                      'static',
                      'push-in',
                      'pull-out',
                      'pan-left',
                      'pan-right',
                      'tilt-up',
                      'tilt-down',
                      'zoom-drift',
                      'ken-burns-tl',
                      'ken-burns-br',
                    ],
                  },
                  moveIntensity: { type: 'number' },
                  framing: { type: 'string' },
                  lighting: { type: 'string' },
                  composition: { type: 'string' },
                  visualNotes: { type: 'string' },
                  colorGrade: {
                    type: 'string',
                    enum: [
                      'neutral-film',
                      'noir-contrast',
                      'warm-tungsten',
                      'cool-slate',
                      'desaturated-editorial',
                      'pastel-airy',
                      'golden-hour',
                      'cyber-teal',
                      'monochrome-film',
                      'vivid-social',
                    ],
                  },
                  transitionIn: {
                    type: 'string',
                    enum: [
                      'cut',
                      'cross-dissolve',
                      'dip-black',
                      'dip-white',
                      'slide-left',
                      'slide-right',
                      'slide-up',
                      'zoom-cut',
                      'iris-fade',
                    ],
                  },
                  transitionDurationSec: { type: 'number' },
                  overlayHeadline: { type: 'string' },
                  overlaySubline: { type: 'string' },
                  overlayPosition: {
                    type: 'string',
                    enum: ['bottom-left', 'bottom-center', 'center', 'left-third', 'end-frame-left'],
                  },
                  showBrandMark: { type: 'boolean' },
                  voScript: { type: 'string' },
                  voDelivery: { type: 'string' },
                  sfxLabel: { type: 'string' },
                  sfxKind: {
                    type: 'string',
                    enum: [
                      'soft-tick',
                      'whoosh',
                      'low-impact',
                      'chime',
                      'shutter',
                      'riser',
                      'pop-click',
                      'bell-ping',
                      'bass-drop',
                    ],
                  },
                },
                required: [
                  'title',
                  'durationSec',
                  'cameraMove',
                  'moveIntensity',
                  'framing',
                  'lighting',
                  'composition',
                  'visualNotes',
                  'colorGrade',
                  'transitionIn',
                  'transitionDurationSec',
                  'overlayHeadline',
                  'overlaySubline',
                  'overlayPosition',
                  'showBrandMark',
                  'voScript',
                  'voDelivery',
                ],
              },
            },
          },
          required: ['projectName', 'brandName', 'productLine', 'brief', 'scenes'],
        },
      },
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Model returned an empty production plan.' });
      return;
    }
    const plan = JSON.parse(text);
    res.json({ plan });
  } catch (err) {
    handleGeminiError(err, res, 'Production planning failed');
  }
});

// 2. Targeted single-scene revision (preserves unrelated scenes & tracks)
app.post('/api/revise-scene', async (req, res) => {
  if (!requireApiKey(res)) return;
  const { instruction, scene, projectContext } = req.body ?? {};
  if (!instruction || typeof instruction !== 'string' || !scene) {
    res.status(400).json({ error: 'Instruction and target scene are required.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'You are a supervising commercial editor performing a SURGICAL revision on a single scene. Modify ONLY the properties requested by the instruction while preserving visual continuity and existing fields that were not asked to change. Keep voiceover scripts naturally paced inside the scene duration (<= 135 WPM).',
      input: JSON.stringify({
        instruction: instruction.trim(),
        currentScene: {
          title: scene.title,
          durationSec: scene.durationSec,
          cameraMove: scene.cameraMove,
          moveIntensity: scene.moveIntensity,
          framing: scene.framing,
          lighting: scene.lighting,
          composition: scene.composition,
          visualNotes: scene.visualNotes,
          colorGrade: scene.colorGrade,
          transitionIn: scene.transitionIn,
          transitionDurationSec: scene.transitionDurationSec,
          overlay: scene.overlay,
          voiceover: {
            script: scene.voiceover?.script,
            delivery: scene.voiceover?.delivery,
            startOffsetSec: scene.voiceover?.startOffsetSec,
          },
        },
        projectContext,
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            patch: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                durationSec: { type: 'number' },
                cameraMove: {
                  type: 'string',
                  enum: [
                    'static',
                    'push-in',
                    'pull-out',
                    'pan-left',
                    'pan-right',
                    'tilt-up',
                    'tilt-down',
                    'zoom-drift',
                    'ken-burns-tl',
                    'ken-burns-br',
                  ],
                },
                moveIntensity: { type: 'number' },
                framing: { type: 'string' },
                lighting: { type: 'string' },
                composition: { type: 'string' },
                visualNotes: { type: 'string' },
                colorGrade: {
                  type: 'string',
                  enum: [
                    'neutral-film',
                    'noir-contrast',
                    'warm-tungsten',
                    'cool-slate',
                    'desaturated-editorial',
                    'pastel-airy',
                    'golden-hour',
                    'cyber-teal',
                    'monochrome-film',
                    'vivid-social',
                  ],
                },
                transitionIn: {
                  type: 'string',
                  enum: [
                    'cut',
                    'cross-dissolve',
                    'dip-black',
                    'dip-white',
                    'slide-left',
                    'slide-right',
                    'slide-up',
                    'zoom-cut',
                    'iris-fade',
                  ],
                },
                transitionDurationSec: { type: 'number' },
                overlayHeadline: { type: 'string' },
                overlaySubline: { type: 'string' },
                overlayPosition: {
                  type: 'string',
                  enum: ['bottom-left', 'bottom-center', 'center', 'left-third', 'end-frame-left'],
                },
                voScript: { type: 'string' },
                voDelivery: { type: 'string' },
                voStartOffsetSec: { type: 'number' },
              },
            },
          },
          required: ['summary', 'patch'],
        },
      },
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Model returned an empty revision response.' });
      return;
    }
    res.json(JSON.parse(text));
  } catch (err) {
    handleGeminiError(err, res, 'Scene revision failed');
  }
});

function cleanWavPcm(wavBuf: Buffer, thresholdRatio = 0.015, tailMs = 45): { buf: Buffer; durationSec: number } {
  if (wavBuf.length < 44 || wavBuf.toString('ascii', 0, 4) !== 'RIFF') {
    return { buf: wavBuf, durationSec: 0 };
  }
  let offset = 12;
  let fmt: { audioFormat: number; numChannels: number; sampleRate: number; bitsPerSample: number } | null = null;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= wavBuf.length) {
    const id = wavBuf.toString('ascii', offset, offset + 4);
    const size = wavBuf.readUInt32LE(offset + 4);
    if (id === 'fmt ') {
      fmt = {
        audioFormat: wavBuf.readUInt16LE(offset + 8),
        numChannels: wavBuf.readUInt16LE(offset + 10),
        sampleRate: wavBuf.readUInt32LE(offset + 12),
        bitsPerSample: wavBuf.readUInt16LE(offset + 22),
      };
    } else if (id === 'data') {
      dataStart = offset + 8;
      dataSize = Math.min(size, wavBuf.length - dataStart);
      break;
    }
    offset += 8 + size + (size % 2);
  }

  if (!fmt || dataStart < 0 || fmt.audioFormat !== 1 || fmt.bitsPerSample !== 16) {
    return { buf: wavBuf, durationSec: 0 };
  }

  const bytesPerFrame = 2 * fmt.numChannels;
  const totalFrames = Math.floor(dataSize / bytesPerFrame);
  if (totalFrames <= 0) return { buf: wavBuf, durationSec: 0 };

  let maxPeak = 0;
  const peaks = new Int16Array(totalFrames);
  for (let i = 0; i < totalFrames; i++) {
    let p = 0;
    for (let c = 0; c < fmt.numChannels; c++) {
      const s = Math.abs(wavBuf.readInt16LE(dataStart + i * bytesPerFrame + c * 2));
      if (s > p) p = s;
    }
    peaks[i] = p;
    if (p > maxPeak) maxPeak = p;
  }

  const thresh = Math.max(120, Math.round(maxPeak * thresholdRatio));
  let first = 0;
  while (first < totalFrames && peaks[first] < thresh) first++;
  let last = totalFrames - 1;
  while (last > first && peaks[last] < thresh) last--;

  const leadPad = Math.round(fmt.sampleRate * 0.02);
  const tailPad = Math.round(fmt.sampleRate * (tailMs / 1000));
  const trimStart = Math.max(0, first - leadPad);
  const trimEnd = Math.min(totalFrames, last + 1 + tailPad);
  const trimmedFrames = Math.max(1, trimEnd - trimStart);
  const pcmData = Buffer.from(wavBuf.subarray(dataStart + trimStart * bytesPerFrame, dataStart + trimEnd * bytesPerFrame));

  // Gentle 12ms fade-in & 28ms fade-out prevents edge clicks / pinching transients on playback & export
  const fadeInFrames = Math.min(Math.floor(trimmedFrames * 0.25), Math.round(fmt.sampleRate * 0.012));
  const fadeOutFrames = Math.min(Math.floor(trimmedFrames * 0.35), Math.round(fmt.sampleRate * 0.028));
  for (let i = 0; i < fadeInFrames; i++) {
    const g = i / Math.max(1, fadeInFrames);
    for (let c = 0; c < fmt.numChannels; c++) {
      const pos = i * bytesPerFrame + c * 2;
      pcmData.writeInt16LE(Math.round(pcmData.readInt16LE(pos) * g), pos);
    }
  }
  for (let i = 0; i < fadeOutFrames; i++) {
    const g = i / Math.max(1, fadeOutFrames);
    const frameIdx = trimmedFrames - 1 - i;
    for (let c = 0; c < fmt.numChannels; c++) {
      const pos = frameIdx * bytesPerFrame + c * 2;
      pcmData.writeInt16LE(Math.round(pcmData.readInt16LE(pos) * g), pos);
    }
  }

  const out = Buffer.alloc(44 + pcmData.length);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + pcmData.length, 4);
  out.write('WAVE', 8);
  out.write('fmt ', 12);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(fmt.numChannels, 22);
  out.writeUInt32LE(fmt.sampleRate, 24);
  out.writeUInt32LE(fmt.sampleRate * bytesPerFrame, 28);
  out.writeUInt16LE(bytesPerFrame, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(pcmData.length, 40);
  pcmData.copy(out, 44);

  return { buf: out, durationSec: Number((trimmedFrames / fmt.sampleRate).toFixed(3)) };
}

// 3. Natural Voiceover Synthesis via Gemini 3.8 Flash Lite TTS (clean trimmed WAV output)
app.post('/api/generate-voiceover', async (req, res) => {
  if (!requireApiKey(res)) return;
  const { script, voice = 'Kore', style = 'Warm, clear, natural narrator — calm and unhurried' } = req.body ?? {};
  if (!script || typeof script !== 'string' || !script.trim()) {
    res.status(400).json({ error: 'Voiceover script text is required.' });
    return;
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: script.trim(),
          annotations: [
            {
              type: 'speech_metadata',
              style: String(style).trim() || 'Clear, natural commercial narrator',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice: ['Charon', 'Kore', 'Puck', 'Fenrir', 'Zephyr'].includes(voice) ? voice : 'Kore',
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'Voiceover model returned no audio data.' });
      return;
    }

    const rawBuf = Buffer.from(audio.data, 'base64');
    const cleaned = cleanWavPcm(rawBuf);

    res.json({
      mimeType: audio.mime_type || 'audio/wav',
      base64Audio: cleaned.buf.toString('base64'),
      durationSec: cleaned.durationSec,
    });
  } catch (err) {
    handleGeminiError(err, res, 'Voiceover synthesis failed');
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Production Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Production Studio server:', err);
  process.exit(1);
});
