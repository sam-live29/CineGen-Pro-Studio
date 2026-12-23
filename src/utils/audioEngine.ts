import type { MusicPreset, ProductionProject, SfxCue, SfxKind } from '../types/studio';
import { computeSceneRanges, computeTotalDuration, dbToGain } from './timecode';
import { computeMusicGainAtTime } from './timelineOps';

/**
 * Computes real normalized waveform peaks from an AudioBuffer for timeline display.
 */
export function extractWaveformPeaks(buffer: AudioBuffer, bars = 48): number[] {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channel.length / bars));
  const peaks: number[] = [];
  let maxVal = 0.001;
  for (let i = 0; i < bars; i++) {
    let sum = 0;
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    for (let j = start; j < end; j++) {
      sum += Math.abs(channel[j]);
    }
    const avg = sum / Math.max(1, end - start);
    peaks.push(avg);
    if (avg > maxVal) maxVal = avg;
  }
  return peaks.map((p) => Number(Math.max(0.06, Math.min(1, p / maxVal)).toFixed(2)));
}

export async function decodeAudioUrl(ctx: AudioContext, url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Audio fetch failed (${res.status}) for ${url}`);
  }
  const buf = await res.arrayBuffer();
  return ctx.decodeAudioData(buf);
}

/**
 * Renders a restrained, studio-grade synthesized music bed into an AudioBuffer
 * so playback and real video export have clean background score even before a custom file is uploaded.
 */
export async function renderMusicPresetBuffer(
  preset: MusicPreset,
  durationSec: number,
  bpm = 78,
  sampleRate = 44100
): Promise<AudioBuffer> {
  const safeDur = Math.max(2, Math.min(120, durationSec));
  const offline = new OfflineAudioContext(2, Math.ceil(safeDur * sampleRate), sampleRate);

  const beat = 60 / Math.max(45, Math.min(160, bpm));

  // Warm low-pass master filter prevents harsh digital brightness / pinch
  const masterFilter = offline.createBiquadFilter();
  masterFilter.type = 'lowpass';
  masterFilter.frequency.value =
    preset === 'tension-bed'
      ? 720
      : preset === 'warm-strings'
        ? 1350
        : preset === 'bright-synth'
          ? 1600
          : preset === 'lo-fi-warm'
            ? 900
            : preset === 'cinematic-boom'
              ? 950
              : preset === 'corporate-lift'
                ? 1500
                : 1050;
  masterFilter.Q.value = 0.5;
  masterFilter.connect(offline.destination);

  // Tailored chord voicings by mood
  const chords =
    preset === 'warm-strings' || preset === 'corporate-lift'
      ? [
          [146.83, 220.0, 261.63, 329.63],
          [116.54, 174.61, 220.0, 293.66],
          [98.0, 146.83, 196.0, 261.63],
          [110.0, 164.81, 220.0, 293.66],
        ]
      : preset === 'bright-synth'
        ? [
            [130.81, 196.0, 246.94, 329.63],
            [146.83, 220.0, 261.63, 329.63],
            [164.81, 246.94, 293.66, 392.0],
            [110.0, 164.81, 220.0, 261.63],
          ]
        : preset === 'lo-fi-warm'
          ? [
              [174.61, 220.0, 261.63, 329.63],
              [164.81, 196.0, 246.94, 293.66],
              [146.83, 174.61, 220.0, 261.63],
              [130.81, 164.81, 196.0, 246.94],
            ]
          : [
              [73.42, 146.83, 220.0],
              [58.27, 116.54, 174.61],
              [65.41, 130.81, 196.0],
              [55.0, 110.0, 164.81],
            ];

  const chordLen = Math.max(beat * 8, safeDur / chords.length);
  chords.forEach((notes, ci) => {
    const start = ci * chordLen;
    if (start >= safeDur) return;
    const end = Math.min(safeDur, start + chordLen + 0.8);
    notes.forEach((freq, ni) => {
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      osc.type =
        preset === 'tension-bed' || preset === 'cinematic-boom'
          ? 'sawtooth'
          : preset === 'bright-synth'
            ? 'triangle'
            : ni === 0
              ? 'sine'
              : 'triangle';
      osc.frequency.value = freq;
      const peak = ni === 0 ? 0.16 : 0.055;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.7);
      gain.gain.setValueAtTime(peak * 0.82, Math.max(start + 0.85, end - 0.9));
      gain.gain.linearRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(masterFilter);
      osc.start(start);
      osc.stop(end + 0.05);
    });
  });

  // Gentle pulse / arpeggio / sub hit synced to BPM
  if (preset !== 'ambient-slate') {
    const pulseNotes =
      preset === 'bright-synth' || preset === 'corporate-lift'
        ? [523.25, 659.25, 587.33, 440.0]
        : [293.66, 329.63, 261.63, 220.0];
    const stepStride = preset === 'bright-synth' ? beat : beat * 2;
    let step = 0;
    for (let t = 0; t < safeDur - 0.4; t += stepStride) {
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      osc.type = preset === 'bright-synth' ? 'triangle' : 'sine';
      if (preset === 'minimal-pulse' || preset === 'cinematic-boom') {
        osc.frequency.setValueAtTime(preset === 'cinematic-boom' ? 92.0 : 73.42, t);
        osc.frequency.exponentialRampToValueAtTime(preset === 'cinematic-boom' ? 38.0 : 48.0, t + 0.42);
      } else {
        osc.frequency.value = pulseNotes[step % pulseNotes.length];
      }
      const peak = preset === 'cinematic-boom' ? 0.16 : preset === 'minimal-pulse' ? 0.12 : 0.06;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.065);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(1.15, stepStride * 0.95));
      osc.connect(gain);
      gain.connect(masterFilter);
      osc.start(t);
      osc.stop(t + 1.25);
      step++;
    }
  }

  return offline.startRendering();
}

/**
 * Clean broadcast voiceover signal chain:
 * - High-pass @ 80Hz removes sub-bass rumble / plosive thump
 * - Gentle low-pass @ 11kHz tames metallic sibilance / pinch
 * - Soft compressor prevents digital clipping or harsh peaks
 */
function createSpeechProcessingChain(ctx: BaseAudioContext, destination: AudioNode): AudioNode {
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 80;
  hp.Q.value = 0.707;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 11000;
  lp.Q.value = 0.5;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -8;
  comp.knee.value = 14;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.01;
  comp.release.value = 0.14;

  hp.connect(lp);
  lp.connect(comp);
  comp.connect(destination);
  return hp;
}

/**
 * Schedules a speech buffer with micro fade-in/out de-click envelopes
 * so playback and seek never produce pops or pinching transients.
 */
function attachDeclickEnvelope(
  gainNode: GainNode,
  when: number,
  durationSec: number,
  targetGain: number
): void {
  const safeDur = Math.max(0.04, durationSec);
  const fadeIn = Math.min(0.018, safeDur * 0.25);
  const fadeOut = Math.min(0.032, safeDur * 0.35);
  gainNode.gain.setValueAtTime(0.0001, when);
  gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, targetGain), when + fadeIn);
  if (safeDur > fadeIn + fadeOut) {
    gainNode.gain.setValueAtTime(Math.max(0.0001, targetGain), when + safeDur - fadeOut);
  }
  gainNode.gain.linearRampToValueAtTime(0.0001, when + safeDur);
}

/**
 * Triggers a clean synthesized SFX cue on the supplied AudioContext + destination.
 */
export function scheduleSfxCue(
  ctx: BaseAudioContext,
  destination: AudioNode,
  kind: SfxKind,
  when: number,
  durationSec: number,
  gainLinear: number
): void {
  if (gainLinear <= 0.001) return;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.connect(destination);

  if (kind === 'soft-tick' || kind === 'shutter') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'shutter' ? 520 : 620, when);
    osc.frequency.exponentialRampToValueAtTime(kind === 'shutter' ? 180 : 240, when + 0.09);
    g.gain.linearRampToValueAtTime(gainLinear * 0.16, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);
    osc.connect(g);
    osc.start(when);
    osc.stop(when + 0.16);
    return;
  }

  if (kind === 'low-impact') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(84, when);
    osc.frequency.exponentialRampToValueAtTime(38, when + Math.min(1.1, durationSec));
    g.gain.linearRampToValueAtTime(gainLinear * 0.38, when + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.5, durationSec));
    osc.connect(g);
    osc.start(when);
    osc.stop(when + Math.max(0.55, durationSec + 0.05));
    return;
  }

  if (kind === 'pop-click') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, when);
    osc.frequency.exponentialRampToValueAtTime(160, when + 0.08);
    g.gain.linearRampToValueAtTime(gainLinear * 0.18, when + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.11);
    osc.connect(g);
    osc.start(when);
    osc.stop(when + 0.13);
    return;
  }

  if (kind === 'bell-ping') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 523.25;
    g.gain.linearRampToValueAtTime(gainLinear * 0.14, when + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.65, durationSec));
    osc.connect(g);
    osc.start(when);
    osc.stop(when + Math.max(0.7, durationSec + 0.05));
    return;
  }

  if (kind === 'bass-drop') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, when);
    osc.frequency.exponentialRampToValueAtTime(34, when + Math.min(1.4, Math.max(0.6, durationSec)));
    g.gain.linearRampToValueAtTime(gainLinear * 0.42, when + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.65, durationSec));
    osc.connect(g);
    osc.start(when);
    osc.stop(when + Math.max(0.7, durationSec + 0.05));
    return;
  }

  if (kind === 'riser') {
    const dur = Math.max(0.6, Math.min(2.5, durationSec));
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, when);
    osc.frequency.exponentialRampToValueAtTime(330, when + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, when);
    lp.frequency.exponentialRampToValueAtTime(980, when + dur);
    g.gain.linearRampToValueAtTime(gainLinear * 0.1, when + dur * 0.88);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(lp);
    lp.connect(g);
    osc.start(when);
    osc.stop(when + dur + 0.05);
    return;
  }

  if (kind === 'chime') {
    [392.0, 523.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const ng = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      ng.gain.setValueAtTime(0.0001, when + idx * 0.07);
      ng.gain.linearRampToValueAtTime(gainLinear * (idx === 0 ? 0.16 : 0.1), when + idx * 0.07 + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.75, durationSec));
      osc.connect(ng);
      ng.connect(destination);
      osc.start(when + idx * 0.07);
      osc.stop(when + Math.max(0.8, durationSec + 0.1));
    });
    return;
  }

  // Soft low-passed breath/whoosh (zero harsh hiss)
  const length = Math.max(1024, Math.floor(ctx.sampleRate * Math.min(2.5, Math.max(0.3, durationSec))));
  const noiseBuf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(160, when);
  filter.frequency.exponentialRampToValueAtTime(620, when + durationSec * 0.45);
  filter.frequency.exponentialRampToValueAtTime(180, when + durationSec);
  g.gain.linearRampToValueAtTime(gainLinear * 0.12, when + durationSec * 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);
  src.connect(filter);
  filter.connect(g);
  src.start(when);
  src.stop(when + durationSec + 0.05);
}

/**
 * Schedules the entire project audio graph (VO + Music with ducking envelope + SFX)
 * starting from `startOffsetSec` into `destination`, returning a stop handle.
 */
export class StudioAudioScheduler {
  private ctx: AudioContext | null = null;
  private activeNodes: AudioNode[] = [];
  private analyser: AnalyserNode | null = null;
  private musicCache = new Map<string, AudioBuffer>();
  private voCache = new Map<string, AudioBuffer>();
  private sfxCache = new Map<string, AudioBuffer>();

  ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  async auditionSfx(cue: SfxCue, masterGainDb: number, trackGainDb: number): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') await ctx.resume();
    const gain = dbToGain(cue.gainDb + trackGainDb + masterGainDb);
    if (cue.audioUrl) {
      try {
        const buf = await this.getOrDecode(this.sfxCache, cue.audioUrl, ctx);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = gain;
        src.connect(g);
        g.connect(this.analyser || ctx.destination);
        src.start();
        return;
      } catch {
        // Fallback to synthesized kind if custom URL fails
      }
    }
    scheduleSfxCue(ctx, this.analyser || ctx.destination, cue.kind, ctx.currentTime + 0.01, cue.durationSec, gain);
  }

  private async getOrDecode(cache: Map<string, AudioBuffer>, url: string, ctx: AudioContext): Promise<AudioBuffer> {
    const hit = cache.get(url);
    if (hit) return hit;
    const decoded = await decodeAudioUrl(ctx, url);
    cache.set(url, decoded);
    return decoded;
  }

  async getMusicBuffer(project: ProductionProject, ctx: AudioContext): Promise<AudioBuffer> {
    if (project.musicTrack.audioUrl) {
      return this.getOrDecode(this.musicCache, project.musicTrack.audioUrl, ctx);
    }
    const dur = Math.max(2, computeTotalDuration(project.scenes));
    const key = `${project.musicTrack.preset}:${project.musicTrack.bpm}:${Math.round(dur)}`;
    const hit = this.musicCache.get(key);
    if (hit) return hit;
    const buf = await renderMusicPresetBuffer(project.musicTrack.preset, dur, project.musicTrack.bpm, ctx.sampleRate);
    this.musicCache.set(key, buf);
    return buf;
  }

  stop(): void {
    this.activeNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    });
    this.activeNodes = [];
  }

  async start(
    project: ProductionProject,
    startOffsetSec: number,
    customDestination?: AudioNode,
    playbackRate = 1
  ): Promise<void> {
    this.stop();
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const safeRate = Math.max(0.25, Math.min(4, Number.isFinite(playbackRate) ? playbackRate : 1));
    const dest = customDestination || this.analyser || ctx.destination;
    const totalDur = Math.max(0.5, computeTotalDuration(project.scenes));
    const remaining = Math.max(0, totalDur - startOffsetSec);
    if (remaining <= 0.05 || project.settings.masterMuted) return;

    const anySolo = project.voTrack.solo || project.musicTrack.solo || project.sfxTrack.solo;
    const playMusic = !project.musicTrack.muted && (!anySolo || project.musicTrack.solo);
    const playVo = !project.voTrack.muted && (!anySolo || project.voTrack.solo);
    const playSfx = !project.sfxTrack.muted && (!anySolo || project.sfxTrack.solo);

    // Pre-decode all required buffers before locking start time so opening syllables never clip.
    let musicBuf: AudioBuffer | null = null;
    if (playMusic) {
      try {
        musicBuf = await this.getMusicBuffer(project, ctx);
      } catch {
        musicBuf = null;
      }
    }

    const voItems: { buf: AudioBuffer; clipStart: number; clipEnd: number; sceneEnd: number }[] = [];
    if (playVo) {
      const ranges = computeSceneRanges(project.scenes);
      await Promise.all(
        ranges.map(async (r) => {
          if (!r.scene.voiceover.audioUrl) return;
          const clipStart = r.startSec + r.scene.voiceover.startOffsetSec;
          try {
            const buf = await this.getOrDecode(this.voCache, r.scene.voiceover.audioUrl, ctx);
            const clipEnd = Math.min(r.endSec, clipStart + buf.duration);
            if (clipEnd > startOffsetSec) {
              voItems.push({ buf, clipStart, clipEnd, sceneEnd: r.endSec });
            }
          } catch {
            // Skip unplayable VO buffer
          }
        })
      );
    }

    const sfxDecoded = new Map<string, AudioBuffer>();
    if (playSfx) {
      await Promise.all(
        project.sfxCues.map(async (cue) => {
          if (!cue.audioUrl || cue.timeSec + 0.05 < startOffsetSec || cue.timeSec >= totalDur) return;
          try {
            const buf = await this.getOrDecode(this.sfxCache, cue.audioUrl, ctx);
            sfxDecoded.set(cue.id, buf);
          } catch {
            // Fall through to synthesized SFX
          }
        })
      );
    }

    const now = ctx.currentTime + 0.04;

    // 1. Music bed with fade & VO auto-ducking curve
    if (musicBuf) {
      const src = ctx.createBufferSource();
      src.buffer = musicBuf;
      src.loop = musicBuf.duration < totalDur;
      src.playbackRate.value = safeRate;

      const gainNode = ctx.createGain();
      const steps = Math.max(12, Math.ceil(remaining * 8));
      const initialGain = computeMusicGainAtTime(project, startOffsetSec);
      gainNode.gain.setValueAtTime(Math.max(0.0001, initialGain), now);
      for (let i = 1; i <= steps; i++) {
        const dt = (i / steps) * remaining;
        const targetG = computeMusicGainAtTime(project, startOffsetSec + dt);
        gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, targetG), now + dt / safeRate);
      }

      src.connect(gainNode);
      gainNode.connect(dest);
      const offsetMod = src.loop ? startOffsetSec % musicBuf.duration : Math.min(startOffsetSec, Math.max(0, musicBuf.duration - 0.05));
      src.start(now, offsetMod);
      src.stop(now + remaining / safeRate + 0.05);
      this.activeNodes.push(src, gainNode);
    }

    // 2. Voiceover clips per scene — filtered & de-clicked for clean speech-only quality
    if (voItems.length > 0) {
      const voGainLinear = dbToGain(project.voTrack.gainDb + project.settings.masterGainDb);
      const speechInput = createSpeechProcessingChain(ctx, dest);
      this.activeNodes.push(speechInput);
      for (const item of voItems) {
        const src = ctx.createBufferSource();
        src.buffer = item.buf;
        src.playbackRate.value = safeRate;
        const g = ctx.createGain();
        src.connect(g);
        g.connect(speechInput);

        if (item.clipStart >= startOffsetSec) {
          const playDur = Math.max(0.04, Math.min(item.buf.duration, item.sceneEnd - item.clipStart));
          const when = now + (item.clipStart - startOffsetSec) / safeRate;
          attachDeclickEnvelope(g, when, playDur / safeRate, voGainLinear);
          src.start(when, 0, playDur);
        } else {
          const seekInClip = startOffsetSec - item.clipStart;
          const playDur = Math.max(0.04, Math.min(item.buf.duration - seekInClip, item.clipEnd - startOffsetSec));
          attachDeclickEnvelope(g, now, playDur / safeRate, voGainLinear);
          src.start(now, seekInClip, playDur);
        }
        this.activeNodes.push(src, g);
      }
    }

    // 3. Synced SFX cues
    if (playSfx) {
      for (const cue of project.sfxCues) {
        if (cue.timeSec + 0.05 < startOffsetSec || cue.timeSec >= totalDur) continue;
        const gain = dbToGain(cue.gainDb + project.sfxTrack.gainDb + project.settings.masterGainDb);
        const when = now + Math.max(0, cue.timeSec - startOffsetSec) / safeRate;
        const buf = sfxDecoded.get(cue.id);
        if (buf) {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = safeRate;
          const g = ctx.createGain();
          g.gain.value = gain;
          src.connect(g);
          g.connect(dest);
          src.start(when);
          this.activeNodes.push(src, g);
          continue;
        }
        scheduleSfxCue(ctx, dest, cue.kind, when, cue.durationSec / safeRate, gain);
      }
    }
  }

  /**
   * Renders the full mixed timeline soundtrack (music bed with auto-ducking +
   * VO clips + synced SFX cues) offline into a stereo AudioBuffer for WebCodecs MP4 export.
   */
  async renderOfflineMix(project: ProductionProject, sampleRate = 48000): Promise<AudioBuffer> {
    const totalDur = Math.max(0.5, computeTotalDuration(project.scenes));
    const totalFrames = Math.max(1, Math.ceil(totalDur * sampleRate));
    const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

    if (project.settings.masterMuted) {
      return offline.startRendering();
    }

    const anySolo = project.voTrack.solo || project.musicTrack.solo || project.sfxTrack.solo;
    const playMusic = !project.musicTrack.muted && (!anySolo || project.musicTrack.solo);
    const playVo = !project.voTrack.muted && (!anySolo || project.voTrack.solo);
    const playSfx = !project.sfxTrack.muted && (!anySolo || project.sfxTrack.solo);

    if (playMusic) {
      try {
        const musicBuf = project.musicTrack.audioUrl
          ? await decodeAudioUrl(offline as unknown as AudioContext, project.musicTrack.audioUrl)
          : await renderMusicPresetBuffer(project.musicTrack.preset, totalDur, project.musicTrack.bpm, sampleRate);
        const src = offline.createBufferSource();
        src.buffer = musicBuf;
        src.loop = musicBuf.duration < totalDur;

        const gainNode = offline.createGain();
        const steps = Math.max(16, Math.ceil(totalDur * 10));
        gainNode.gain.setValueAtTime(Math.max(0.0001, computeMusicGainAtTime(project, 0)), 0);
        for (let i = 1; i <= steps; i++) {
          const t = (i / steps) * totalDur;
          gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, computeMusicGainAtTime(project, t)), t);
        }
        src.connect(gainNode);
        gainNode.connect(offline.destination);
        src.start(0);
        src.stop(totalDur);
      } catch {
        // Skip music bed if decode fails
      }
    }

    if (playVo) {
      const ranges = computeSceneRanges(project.scenes);
      const voGainLinear = dbToGain(project.voTrack.gainDb + project.settings.masterGainDb);
      const speechInput = createSpeechProcessingChain(offline, offline.destination);
      await Promise.all(
        ranges.map(async (r) => {
          if (!r.scene.voiceover.audioUrl) return;
          try {
            const buf = await decodeAudioUrl(offline as unknown as AudioContext, r.scene.voiceover.audioUrl);
            const clipStart = r.startSec + r.scene.voiceover.startOffsetSec;
            const maxPlay = Math.max(0.04, Math.min(buf.duration, r.endSec - clipStart));
            if (clipStart >= totalDur || maxPlay <= 0.04) return;
            const src = offline.createBufferSource();
            src.buffer = buf;
            const g = offline.createGain();
            attachDeclickEnvelope(g, Math.max(0, clipStart), maxPlay, voGainLinear);
            src.connect(g);
            g.connect(speechInput);
            src.start(Math.max(0, clipStart), 0, maxPlay);
          } catch {
            // Skip unplayable VO buffer
          }
        })
      );
    }

    if (playSfx) {
      await Promise.all(
        project.sfxCues.map(async (cue) => {
          if (cue.timeSec >= totalDur) return;
          const gain = dbToGain(cue.gainDb + project.sfxTrack.gainDb + project.settings.masterGainDb);
          if (cue.audioUrl) {
            try {
              const buf = await decodeAudioUrl(offline as unknown as AudioContext, cue.audioUrl);
              const src = offline.createBufferSource();
              src.buffer = buf;
              const g = offline.createGain();
              g.gain.value = gain;
              src.connect(g);
              g.connect(offline.destination);
              src.start(Math.max(0, cue.timeSec));
              return;
            } catch {
              // Fall through to synthesized SFX
            }
          }
          scheduleSfxCue(offline, offline.destination, cue.kind, Math.max(0, cue.timeSec), cue.durationSec, gain);
        })
      );
    }

    return offline.startRendering();
  }
}

export const sharedAudioScheduler = new StudioAudioScheduler();
