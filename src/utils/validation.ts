import type { ProductionProject, ValidationIssue } from '../types/studio';
import { computeTotalDuration, evaluateVoiceoverFit } from './timecode';

export function validateProduction(project: ProductionProject): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const totalDuration = computeTotalDuration(project.scenes);
  const targetDuration = project.settings.targetDurationSec;

  // 1. Empty scenes check
  if (project.scenes.length === 0) {
    issues.push({
      id: 'empty-project',
      severity: 'error',
      category: 'Assets',
      message: 'No scenes in timeline',
      detail: 'Add at least one scene before exporting.',
    });
    return issues;
  }

  // 2. Duration check against target
  const delta = Math.abs(totalDuration - targetDuration);
  if (delta <= 0.05) {
    issues.push({
      id: 'duration-match',
      severity: 'pass',
      category: 'Duration',
      message: 'Timeline duration matches target',
      detail: `${totalDuration.toFixed(2)}s matches target ${targetDuration.toFixed(2)}s.`,
    });
  } else if (delta <= 0.5) {
    issues.push({
      id: 'duration-drift',
      severity: 'warning',
      category: 'Duration',
      message: 'Minor duration variance',
      detail: `Timeline is ${totalDuration.toFixed(2)}s vs target ${targetDuration.toFixed(2)}s (delta ${delta.toFixed(2)}s).`,
    });
  } else {
    issues.push({
      id: 'duration-mismatch',
      severity: 'error',
      category: 'Duration',
      message: 'Duration mismatch with target',
      detail: `Timeline is ${totalDuration.toFixed(2)}s vs target ${targetDuration.toFixed(2)}s (delta ${delta.toFixed(2)}s). Adjust scene durations or project target.`,
    });
  }

  // 3. Per-scene checks: missing/broken assets, durations, VO fit, text overflow
  const isVertical = project.settings.aspectRatio === '9:16';
  const maxHeadlineChars = isVertical ? 22 : 34;
  const maxSublineChars = isVertical ? 42 : 68;
  let brokenCount = 0;
  let voOverflowCount = 0;
  let textOverflowCount = 0;
  let ungeneratedVoCount = 0;

  project.scenes.forEach((scene, index) => {
    const label = `Scene ${String(index + 1).padStart(2, '0')} (${scene.title})`;

    if (!scene.mediaUrl || scene.assetBroken) {
      brokenCount++;
      issues.push({
        id: `asset-${scene.id}`,
        severity: 'error',
        category: 'Assets',
        sceneId: scene.id,
        message: `${label}: missing or broken visual frame`,
        detail: scene.assetBroken
          ? 'Media failed to decode during preview. Upload a valid image or video.'
          : 'No visual asset assigned to this scene.',
      });
    }

    if (scene.durationSec < 1) {
      issues.push({
        id: `dur-${scene.id}`,
        severity: 'warning',
        category: 'Duration',
        sceneId: scene.id,
        message: `${label}: very short duration (${scene.durationSec.toFixed(2)}s)`,
        detail: 'Shots under 1.0s may feel rushed unless intended as a flash cut.',
      });
    }

    const fit = evaluateVoiceoverFit(scene);
    if (fit.status === 'overflow') {
      voOverflowCount++;
      issues.push({
        id: `vo-fit-${scene.id}`,
        severity: 'error',
        category: 'Voiceover',
        sceneId: scene.id,
        message: `${label}: voiceover exceeds scene duration`,
        detail: `Estimated ${fit.estimatedSec.toFixed(1)}s (${fit.wpm} WPM) inside ${fit.availableSec.toFixed(1)}s available window. Trim script or lengthen scene.`,
      });
    } else if (fit.status === 'tight') {
      issues.push({
        id: `vo-tight-${scene.id}`,
        severity: 'warning',
        category: 'Voiceover',
        sceneId: scene.id,
        message: `${label}: tight narration pacing`,
        detail: `Estimated ${fit.estimatedSec.toFixed(1)}s (${fit.wpm} WPM) leaves minimal breathing room before the cut.`,
      });
    }

    if (scene.voiceover.script.trim().length > 0 && !scene.voiceover.audioUrl) {
      ungeneratedVoCount++;
    }

    const hlLen = scene.overlay.headline.trim().length;
    const subLen = scene.overlay.subline.trim().length;
    if (hlLen > maxHeadlineChars || subLen > maxSublineChars) {
      textOverflowCount++;
      issues.push({
        id: `text-${scene.id}`,
        severity: 'warning',
        category: 'Typography',
        sceneId: scene.id,
        message: `${label}: overlay copy may overflow frame`,
        detail: `Headline ${hlLen}/${maxHeadlineChars} chars, subline ${subLen}/${maxSublineChars} chars for ${project.settings.aspectRatio}.`,
      });
    }
  });

  if (brokenCount === 0) {
    issues.push({
      id: 'assets-ok',
      severity: 'pass',
      category: 'Assets',
      message: 'All scene frames verified',
      detail: `${project.scenes.length} visual assets resolved with no broken references.`,
    });
  }

  if (voOverflowCount === 0) {
    issues.push({
      id: 'vo-pacing-ok',
      severity: 'pass',
      category: 'Voiceover',
      message: 'Narration pacing fits scene timings',
      detail: 'No voiceover lines exceed their scene windows.',
    });
  }

  if (ungeneratedVoCount > 0) {
    issues.push({
      id: 'vo-unrendered',
      severity: 'warning',
      category: 'Voiceover',
      message: `${ungeneratedVoCount} scripted VO clip(s) not yet synthesized`,
      detail: 'Generate voiceover audio or upload narration clips before final export so audio is embedded.',
    });
  }

  if (textOverflowCount === 0) {
    issues.push({
      id: 'text-ok',
      severity: 'pass',
      category: 'Typography',
      message: 'On-screen typography within safe bounds',
      detail: `Checked against ${project.settings.aspectRatio} title-safe margins.`,
    });
  }

  // 4. Audio gain & clipping / headroom checks
  const voActive = !project.voTrack.muted && project.scenes.some((s) => s.voiceover.audioUrl || s.voiceover.script.trim());
  const musicActive = !project.musicTrack.muted;
  const maxPeakDb =
    Math.max(
      voActive ? project.voTrack.gainDb : -48,
      musicActive ? project.musicTrack.gainDb : -48,
      !project.sfxTrack.muted && project.sfxCues.length > 0 ? Math.max(...project.sfxCues.map((c) => c.gainDb)) + project.sfxTrack.gainDb : -48
    ) + project.settings.masterGainDb;

  if (maxPeakDb > 0) {
    issues.push({
      id: 'audio-clip',
      severity: 'error',
      category: 'Audio',
      message: `Clipping risk detected (+${maxPeakDb.toFixed(1)} dB peak)`,
      detail: 'Lower master or track gain so combined peaks stay below -1.0 dBTP.',
    });
  } else if (voActive && musicActive && project.musicTrack.gainDb > project.voTrack.gainDb - 4 && project.voTrack.duckingDb > -6) {
    issues.push({
      id: 'audio-masking',
      severity: 'warning',
      category: 'Audio',
      message: 'Music may mask voiceover intelligibility',
      detail: 'Lower music bed level or increase auto-ducking beyond -6 dB during narration.',
    });
  } else {
    issues.push({
      id: 'audio-ok',
      severity: 'pass',
      category: 'Audio',
      message: 'Audio headroom and balance look clean',
      detail: `Estimated peak ${maxPeakDb <= -40 ? '-∞' : `${maxPeakDb.toFixed(1)} dB`} with ${project.voTrack.duckingDb} dB VO ducking.`,
    });
  }

  // 5. SFX timeline bounds check
  const outOfBoundsSfx = project.sfxCues.filter((c) => c.timeSec > totalDuration - 0.05);
  if (outOfBoundsSfx.length > 0) {
    issues.push({
      id: 'sfx-oob',
      severity: 'warning',
      category: 'Audio',
      message: `${outOfBoundsSfx.length} SFX cue(s) sit past timeline end`,
      detail: 'Move or delete cues positioned after the final frame.',
    });
  }

  // 6. Visual continuity check (brand name on final frame)
  const lastScene = project.scenes[project.scenes.length - 1];
  if (!lastScene.overlay.showBrandMark && !lastScene.overlay.headline.trim()) {
    issues.push({
      id: 'endframe-missing',
      severity: 'warning',
      category: 'Continuity',
      message: 'Final scene has no brand mark or end-frame text',
      detail: 'Enable the brand lockup on the closing shot for a resolved commercial finish.',
    });
  } else {
    issues.push({
      id: 'endframe-ok',
      severity: 'pass',
      category: 'Continuity',
      message: 'Closing brand frame configured',
      detail: `Final shot "${lastScene.title}" resolves with brand identity.`,
    });
  }

  return issues;
}

export function summarizeValidation(issues: ValidationIssue[]) {
  return {
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    passes: issues.filter((i) => i.severity === 'pass').length,
  };
}
