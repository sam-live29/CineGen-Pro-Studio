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

  // Low-pass master filter for warm non-harsh commercial mix
  const masterFilter = offline.createBiquadFilter();
  masterFilter.type = 'lowpass';
  masterFilter.frequency.value = preset === 'tension-bed' ? 900 : preset === 'warm-strings' ? 1800 : 1350;
  masterFilter.connect(offline.destination);

  // Subtle ambient drone pad chords (D minor 9 -> Bb maj7 -> G minor 7 -> A sus4)
  const chords =
    preset === 'warm-strings'
      ? [
          [146.83, 220.0, 261.63, 329.63],
          [116.54, 174.61, 220.0, 293.66],
          [98.0, 146.83, 196.0, 261.63],
          [110.0, 164.81, 220.0, 293.66],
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
      osc.type = preset === 'tension-bed' ? 'sawtooth' : ni === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      const peak = ni === 0 ? 0.16 : 0.055;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.9);
      gain.gain.setValueAtTime(peak * 0.82, Math.max(start + 1.0, end - 1.0));
      gain.gain.linearRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(masterFilter);
      osc.start(start);
      osc.stop(end + 0.05);
    });
  });

  // Gentle pulse / felt piano hits synced to BPM
  if (preset !== 'ambient-slate') {
    const pulseNotes = [293.66, 329.63, 261.63, 220.0];
    let step = 0;
    for (let t = 0; t < safeDur - 0.5; t += beat * 2) {
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      osc.type = 'sine';
      osc.frequency.value = preset === 'minimal-pulse' ? 73.42 : pulseNotes[step % pulseNotes.length];
      if (preset === 'minimal-pulse') {
        osc.frequency.exponentialRampToValueAtTime(48.0, t + 0.35);
      }
      const peak = preset === 'minimal-pulse' ? 0.18 : 0.09;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(1.1, beat * 1.9));
      osc.connect(gain);
      gain.connect(masterFilter);
      osc.start(t);
      osc.stop(t + 1.2);
      step++;
    }
  }

  return offline.startRendering();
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
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(kind === 'shutter' ? 1400 : 1900, when);
    osc.frequency.exponentialRampToValueAtTime(kind === 'shutter' ? 220 : 620, when + 0.08);
    g.gain.linearRampToValueAtTime(gainLinear * 0.35, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);
    osc.connect(g);
    osc.start(when);
    osc.stop(when + 0.16);
    return;
  }

  if (kind === 'low-impact') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, when);
    osc.frequency.exponentialRampToValueAtTime(36, when + Math.min(1.2, durationSec));
    g.gain.linearRampToValueAtTime(gainLinear * 0.55, when + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.5, durationSec));
    osc.connect(g);
    osc.start(when);
    osc.stop(when + Math.max(0.55, durationSec + 0.05));
    return;
  }

  if (kind === 'chime') {
    [587.33, 880.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const ng = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      ng.gain.setValueAtTime(0.0001, when + idx * 0.06);
      ng.gain.linearRampToValueAtTime(gainLinear * (idx === 0 ? 0.25 : 0.14), when + idx * 0.06 + 0.015);
      ng.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.7, durationSec));
      osc.connect(ng);
      ng.connect(destination);
      osc.start(when + idx * 0.06);
      osc.stop(when + Math.max(0.75, durationSec + 0.1));
    });
    return;
  }

  // Whoosh via filtered noise burst
  const length = Math.max(1024, Math.floor(ctx.sampleRate * Math.min(2.5, Math.max(0.3, durationSec))));
  const noiseBuf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(180, when);
  filter.frequency.exponentialRampToValueAtTime(1250, when + durationSec * 0.45);
  filter.frequency.exponentialRampToValueAtTime(240, when + durationSec);
  g.gain.linearRampToValueAtTime(gainLinear * 0.22, when + durationSec * 0.4);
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
    customDestination?: AudioNode
  ): Promise<void> {
    this.stop();
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const dest = customDestination || this.analyser || ctx.destination;
    const now = ctx.currentTime + 0.03;
    const totalDur = Math.max(0.5, computeTotalDuration(project.scenes));
    const remaining = Math.max(0, totalDur - startOffsetSec);
    if (remaining <= 0.05 || project.settings.masterMuted) return;

    const anySolo = project.voTrack.solo || project.musicTrack.solo || project.sfxTrack.solo;

    // 1. Music bed with fade & VO auto-ducking curve
    const playMusic = !project.musicTrack.muted && (!anySolo || project.musicTrack.solo);
    if (playMusic) {
      try {
        const musicBuf = await this.getMusicBuffer(project, ctx);
        const src = ctx.createBufferSource();
        src.buffer = musicBuf;
        src.loop = musicBuf.duration < totalDur;

        const gainNode = ctx.createGain();
        const steps = Math.max(12, Math.ceil(remaining * 8));
        const initialGain = computeMusicGainAtTime(project, startOffsetSec);
        gainNode.gain.setValueAtTime(Math.max(0.0001, initialGain), now);
        for (let i = 1; i <= steps; i++) {
          const dt = (i / steps) * remaining;
          const targetG = computeMusicGainAtTime(project, startOffsetSec + dt);
          gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, targetG), now + dt);
        }

        src.connect(gainNode);
        gainNode.connect(dest);
        const offsetMod = src.loop ? startOffsetSec % musicBuf.duration : Math.min(startOffsetSec, Math.max(0, musicBuf.duration - 0.05));
        src.start(now, offsetMod);
        src.stop(now + remaining + 0.05);
        this.activeNodes.push(src, gainNode);
      } catch {
        // Music decode error ignored gracefully; visual preview continues
      }
    }

    // 2. Voiceover clips per scene
    const playVo = !project.voTrack.muted && (!anySolo || project.voTrack.solo);
    if (playVo) {
      const ranges = computeSceneRanges(project.scenes);
      const voGainLinear = dbToGain(project.voTrack.gainDb + project.settings.masterGainDb);
      for (const r of ranges) {
        if (!r.scene.voiceover.audioUrl) continue;
        const clipStart = r.startSec + r.scene.voiceover.startOffsetSec;
        try {
          const buf = await this.getOrDecode(this.voCache, r.scene.voiceover.audioUrl, ctx);
          const clipEnd = Math.min(r.endSec, clipStart + buf.duration);
          if (clipEnd <= startOffsetSec) continue;

          const src = ctx.createBufferSource();
          src.buffer = buf;
          const g = ctx.createGain();
          g.gain.value = voGainLinear;
          src.connect(g);
          g.connect(dest);

          if (clipStart >= startOffsetSec) {
            src.start(now + (clipStart - startOffsetSec), 0, Math.min(buf.duration, r.endSec - clipStart));
          } else {
            const seekInClip = startOffsetSec - clipStart;
            const playDur = Math.max(0.05, Math.min(buf.duration - seekInClip, clipEnd - startOffsetSec));
            src.start(now, seekInClip, playDur);
          }
          this.activeNodes.push(src, g);
        } catch {
          // Skip unplayable VO buffer
        }
      }
    }

    // 3. Synced SFX cues
    const playSfx = !project.sfxTrack.muted && (!anySolo || project.sfxTrack.solo);
    if (playSfx) {
      for (const cue of project.sfxCues) {
        if (cue.timeSec + 0.05 < startOffsetSec || cue.timeSec >= totalDur) continue;
        const gain = dbToGain(cue.gainDb + project.sfxTrack.gainDb + project.settings.masterGainDb);
        const when = now + Math.max(0, cue.timeSec - startOffsetSec);
        if (cue.audioUrl) {
          try {
            const buf = await this.getOrDecode(this.sfxCache, cue.audioUrl, ctx);
            const src = ctx.createBufferSource();
            src.buffer = buf;
            const g = ctx.createGain();
            g.gain.value = gain;
            src.connect(g);
            g.connect(dest);
            src.start(when);
            this.activeNodes.push(src, g);
            continue;
          } catch {
            // Fall through to synthesized SFX
          }
        }
        scheduleSfxCue(ctx, dest, cue.kind, when, cue.durationSec, gain);
      }
    }
  }
}

export const sharedAudioScheduler = new StudioAudioScheduler();
