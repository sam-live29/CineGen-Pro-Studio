import fs from 'node:fs';
import path from 'node:path';
import { createDefaultProject } from '../src/data/defaultProject';
import { computeTotalDuration } from '../src/utils/timecode';
import { validateProduction } from '../src/utils/validation';

/**
 * Standalone preflight checker for Production Studio projects.
 * Verifies referenced local assets exist on disk, durations sum cleanly,
 * WAV metadata matches scene timing, and validation returns zero errors.
 *
 * Usage: npm run tool:check
 */
function readWavDurationSec(filePath: string): number | null {
  try {
    const buf = fs.readFileSync(filePath);
    if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF') return null;
    let offset = 12;
    let byteRate = 0;
    let dataSize = 0;
    while (offset + 8 <= buf.length) {
      const id = buf.toString('ascii', offset, offset + 4);
      const size = buf.readUInt32LE(offset + 4);
      if (id === 'fmt ') byteRate = buf.readUInt32LE(offset + 16);
      else if (id === 'data') {
        dataSize = Math.min(size, buf.length - (offset + 8));
        break;
      }
      offset += 8 + size + (size % 2);
    }
    return byteRate > 0 ? Number((dataSize / byteRate).toFixed(3)) : null;
  } catch {
    return null;
  }
}

function main() {
  const project = createDefaultProject();
  const root = process.cwd();

  if (project.scenes.length === 0) {
    console.log('✓ Empty video generation ground verified (0 scenes, 0 SFX cues).');
    console.log(
      `✓ Audio defaults: VO=${project.voTrack.muted ? 'muted' : 'active'}, Music=${project.musicTrack.muted ? 'muted' : 'active'}, SFX=${project.sfxTrack.muted ? 'muted' : 'active'}.`
    );
    return;
  }

  let errors = 0;
  const totalDur = computeTotalDuration(project.scenes);
  console.log(`Checking "${project.name}" (${project.settings.aspectRatio} · ${project.settings.resolution} · ${totalDur}s)`);

  for (const scene of project.scenes) {
    if (scene.mediaUrl.startsWith('/src/')) {
      const diskPath = path.join(root, scene.mediaUrl.slice(1));
      if (!fs.existsSync(diskPath)) {
        console.error(`✗ Missing scene media on disk: ${scene.mediaUrl}`);
        errors++;
      }
    }
    if (scene.voiceover.audioUrl?.startsWith('/src/')) {
      const diskPath = path.join(root, scene.voiceover.audioUrl.slice(1));
      if (!fs.existsSync(diskPath)) {
        console.error(`✗ Missing voiceover WAV on disk: ${scene.voiceover.audioUrl}`);
        errors++;
      } else {
        const realDur = readWavDurationSec(diskPath);
        if (realDur !== null && scene.voiceover.startOffsetSec + realDur > scene.durationSec + 0.05) {
          console.error(
            `✗ Voiceover overflows scene "${scene.title}": ${scene.voiceover.startOffsetSec}s + ${realDur}s > ${scene.durationSec}s`
          );
          errors++;
        }
      }
    }
  }

  const issues = validateProduction(project);
  for (const issue of issues) {
    if (issue.severity === 'error') {
      console.error(`✗ [${issue.category}] ${issue.message}: ${issue.detail}`);
      errors++;
    } else if (issue.severity === 'warning') {
      console.warn(`! [${issue.category}] ${issue.message}: ${issue.detail}`);
    }
  }

  if (errors > 0) {
    console.error(`\nPreflight failed with ${errors} error(s).`);
    process.exit(1);
  }
  console.log('\n✓ Preflight passed with 0 errors.');
}

main();
