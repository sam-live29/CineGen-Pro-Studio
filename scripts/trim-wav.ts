import fs from 'node:fs';
import path from 'node:path';

/**
 * Standalone PCM WAV cleanup tool:
 * - Trims dead leading/trailing silence
 * - Applies smooth 12ms fade-in and 28ms fade-out to remove edge clicks / pinch transients
 * - Reports exact durationSec, sample rate, channels, and peak level (dBFS)
 *
 * Usage: npm run tool:trim-wav -- <input.wav> [output.wav]
 */
function main() {
  const [, , inputArg, outputArg] = process.argv;
  if (!inputArg) {
    console.error('Usage: npm run tool:trim-wav -- <input.wav> [output.wav]');
    process.exit(1);
  }

  const inputPath = path.resolve(inputArg);
  const outputPath = path.resolve(outputArg || inputArg);
  if (!fs.existsSync(inputPath)) {
    console.error(`File not found: ${inputPath}`);
    process.exit(1);
  }

  const wavBuf = fs.readFileSync(inputPath);
  if (wavBuf.length < 44 || wavBuf.toString('ascii', 0, 4) !== 'RIFF') {
    console.error('Input is not a valid RIFF WAV file.');
    process.exit(1);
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
    console.error(`Unsupported WAV format (expected 16-bit PCM): ${JSON.stringify(fmt)}`);
    process.exit(1);
  }

  const bytesPerFrame = 2 * fmt.numChannels;
  const totalFrames = Math.floor(dataSize / bytesPerFrame);
  const peaks = new Int16Array(totalFrames);
  let maxPeak = 0;

  for (let i = 0; i < totalFrames; i++) {
    let p = 0;
    for (let c = 0; c < fmt.numChannels; c++) {
      const s = Math.abs(wavBuf.readInt16LE(dataStart + i * bytesPerFrame + c * 2));
      if (s > p) p = s;
    }
    peaks[i] = p;
    if (p > maxPeak) maxPeak = p;
  }

  const threshold = Math.max(120, Math.round(maxPeak * 0.015));
  let first = 0;
  while (first < totalFrames && peaks[first] < threshold) first++;
  let last = totalFrames - 1;
  while (last > first && peaks[last] < threshold) last--;

  const leadPad = Math.round(fmt.sampleRate * 0.02);
  const tailPad = Math.round(fmt.sampleRate * 0.045);
  const trimStart = Math.max(0, first - leadPad);
  const trimEnd = Math.min(totalFrames, last + 1 + tailPad);
  const trimmedFrames = Math.max(1, trimEnd - trimStart);
  const pcmData = Buffer.from(wavBuf.subarray(dataStart + trimStart * bytesPerFrame, dataStart + trimEnd * bytesPerFrame));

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

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, out);

  const origSec = (totalFrames / fmt.sampleRate).toFixed(3);
  const nextSec = (trimmedFrames / fmt.sampleRate).toFixed(3);
  const peakDbfs = maxPeak > 0 ? (20 * Math.log10(maxPeak / 32768)).toFixed(1) : '-inf';

  console.log(
    JSON.stringify(
      {
        output: path.relative(process.cwd(), outputPath),
        origDurationSec: Number(origSec),
        durationSec: Number(nextSec),
        sampleRate: fmt.sampleRate,
        channels: fmt.numChannels,
        peakDbfs,
        bytes: out.length,
      },
      null,
      2
    )
  );
}

main();
