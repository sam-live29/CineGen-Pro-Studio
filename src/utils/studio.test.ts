import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProductionProject, Scene } from '../types/studio';
import {
  formatTimecode,
  formatClockTime,
  computeSceneRanges,
  computeTotalDuration,
  findSceneAtTime,
  evaluateVoiceoverFit,
  snapToFrame,
} from './timecode';
import { createHistory, pushHistory, undoHistory, redoHistory, canUndo, canRedo } from './history';
import {
  updateSceneById,
  resizeSceneDuration,
  reorderScenes,
  splitSceneAtTime,
  duplicateScene,
  deleteScene,
  computeMusicGainAtTime,
  buildScriptPacingEnvelope,
} from './timelineOps';
import { validateProduction } from './validation';
import { createDefaultProject } from '../data/defaultProject';
import { computeFittedStageRect, resolveStageAspect } from './stageFit';
import {
  VIDEO_STYLES,
  listVideoStyles,
  resolveStyleByKeyword,
  applyVideoStyleToProject,
} from '../data/videoStyles';
import {
  PLATFORM_PRESETS,
  resolvePlatformByKeyword,
  applyPlatformPresetToProject,
} from '../data/platformPresets';
import {
  buildSceneImagePrompt,
  estimateSpeechDurationSec,
  allocateSceneDurations,
  suggestCameraSequence,
  generateSubtitlesSrt,
  generateSubtitlesVtt,
} from './promptBuilder';
import { listSkillRecipes, searchSkillRecipes } from './recipeCatalog';

function createTestScene(id: string, title: string, durationSec: number, script: string, showBrandMark = false): Scene {
  return {
    id,
    title,
    durationSec,
    mediaType: 'image',
    mediaUrl: `https://example.com/${id}.jpg`,
    cameraMove: 'static',
    moveIntensity: 0.2,
    framing: '35mm Medium',
    lighting: 'Neutral key',
    composition: 'Centered subject',
    visualNotes: 'Test frame',
    colorGrade: 'neutral-film',
    transitionIn: 'cut',
    transitionDurationSec: 0,
    overlay: {
      headline: showBrandMark ? 'TEST' : '',
      subline: '',
      position: 'bottom-left',
      scale: 1,
      showBrandMark,
    },
    voiceover: {
      script,
      delivery: 'Calm',
      startOffsetSec: 0.4,
      waveform: buildScriptPacingEnvelope(script, 32),
      source: 'script-only',
    },
  };
}

function createFixtureProject(): ProductionProject {
  const base = createDefaultProject();
  return {
    ...base,
    name: 'Test Production',
    settings: { ...base.settings, targetDurationSec: 30 },
    voTrack: { ...base.voTrack, muted: false },
    musicTrack: { ...base.musicTrack, muted: false },
    brand: { ...base.brand, name: 'TEST', productLine: 'LINE' },
    scenes: [
      createTestScene('scene-01', 'Opening', 6, 'Every detail, measured carefully.'),
      createTestScene('scene-02', 'Detail', 6, 'Built with precision.'),
      createTestScene('scene-03', 'Hero', 6.5, 'Quiet form and function.'),
      createTestScene('scene-04', 'Context', 5.5, 'Designed for daily use.'),
      createTestScene('scene-05', 'End Frame', 6, 'Test line.', true),
    ],
  };
}

test('createDefaultProject ships as a clean empty speech-only video generation ground', () => {
  const proj = createDefaultProject();
  assert.equal(proj.id, 'empty-stage');
  assert.equal(proj.name, 'Untitled Video');
  assert.equal(proj.brand.name, '');
  assert.equal(proj.scenes.length, 0);
  assert.equal(proj.sfxCues.length, 0);
  assert.equal(computeTotalDuration(proj.scenes), 0);
  assert.equal(proj.settings.aspectRatio, '16:9');
  assert.equal(proj.settings.resolution, '1920x1080');
  assert.equal(proj.voTrack.muted, false);
  assert.equal(proj.musicTrack.muted, true);
  assert.equal(proj.sfxTrack.muted, true);
});

test('formatTimecode formats exact SMPTE frames at 24fps and 30fps', () => {
  assert.equal(formatTimecode(0, 24), '00:00:00:00');
  assert.equal(formatTimecode(1.5, 24), '00:00:01:12');
  assert.equal(formatTimecode(65.25, 24), '00:01:05:06');
  assert.equal(formatTimecode(10.5, 30), '00:00:10:15');
  assert.equal(snapToFrame(1.03, 24), 1.0416666666666667);
});

test('formatClockTime formats native browser player duration strings', () => {
  assert.equal(formatClockTime(0), '0:00');
  assert.equal(formatClockTime(9.8), '0:09');
  assert.equal(formatClockTime(10), '0:10');
  assert.equal(formatClockTime(65.4), '1:05');
  assert.equal(formatClockTime(3661), '1:01:01');
  assert.equal(formatClockTime(-5), '0:00');
});

test('computeSceneRanges and findSceneAtTime map exact offsets', () => {
  const project = createFixtureProject();
  const ranges = computeSceneRanges(project.scenes);
  assert.equal(ranges.length, 5);
  assert.equal(ranges[0].startSec, 0);
  assert.equal(ranges[0].endSec, 6);
  assert.equal(ranges[1].startSec, 6);
  assert.equal(computeTotalDuration(project.scenes), 30);

  assert.equal(findSceneAtTime(ranges, 0)?.scene.id, 'scene-01');
  assert.equal(findSceneAtTime(ranges, 6.2)?.scene.id, 'scene-02');
  assert.equal(findSceneAtTime(ranges, 29.9)?.scene.id, 'scene-05');
});

test('undo/redo history stack reverts and reapplies cleanly', () => {
  let h = createHistory(10);
  assert.equal(canUndo(h), false);
  h = pushHistory(h, 20);
  h = pushHistory(h, 30);
  assert.equal(h.present, 30);
  assert.equal(canUndo(h), true);
  h = undoHistory(h);
  assert.equal(h.present, 20);
  assert.equal(canRedo(h), true);
  h = redoHistory(h);
  assert.equal(h.present, 30);
});

test('updateSceneById preserves unrelated scenes and tracks', () => {
  const original = createFixtureProject();
  const updated = resizeSceneDuration(original, 'scene-02', 8);
  assert.equal(updated.scenes[1].durationSec, 8);
  assert.equal(updated.scenes[0], original.scenes[0]);
  assert.equal(updated.scenes[2], original.scenes[2]);
  assert.equal(updated.musicTrack, original.musicTrack);
  assert.equal(updated.voTrack, original.voTrack);

  const renamed = updateSceneById(updated, 'scene-03', { title: 'Hero Dial' });
  assert.equal(renamed.scenes[2].title, 'Hero Dial');
  assert.equal(renamed.scenes[1].durationSec, 8);
});

test('split, reorder, duplicate, and delete behave deterministically', () => {
  const project = createFixtureProject();
  const reordered = reorderScenes(project, 0, 2);
  assert.equal(reordered.scenes[2].id, 'scene-01');

  const split = splitSceneAtTime(project, 3.0);
  assert.equal(split.project.scenes.length, 6);
  assert.equal(split.project.scenes[0].durationSec, 3);
  assert.equal(split.project.scenes[1].durationSec, 3);

  const dup = duplicateScene(project, 'scene-01');
  assert.equal(dup.project.scenes.length, 6);
  const removed = deleteScene(dup.project, dup.newSceneId!);
  assert.equal(removed.scenes.length, 5);
});

test('evaluateVoiceoverFit detects comfortable vs overloaded narration', () => {
  const project = createFixtureProject();
  const goodFit = evaluateVoiceoverFit(project.scenes[0]);
  assert.equal(goodFit.status, 'ok');

  const overloaded = {
    ...project.scenes[0],
    durationSec: 2,
    voiceover: {
      ...project.scenes[0].voiceover,
      script:
        'This sentence contains far too many words to speak clearly inside a two second cut without rushing the narrator unnaturally.',
      actualDurationSec: undefined,
    },
  };
  assert.equal(evaluateVoiceoverFit(overloaded).status, 'overflow');
});

test('music auto-ducking reduces bed level during active voiceover', () => {
  const project = createFixtureProject();
  const gainQuiet = computeMusicGainAtTime(project, 0.1);
  const gainDuringVo = computeMusicGainAtTime(project, 2.0);
  const gainNoDuck = computeMusicGainAtTime(
    { ...project, voTrack: { ...project.voTrack, duckingDb: 0 } },
    2.0
  );
  assert.ok(gainQuiet < gainNoDuck);
  assert.ok(gainDuringVo < gainNoDuck);
});

test('validateProduction catches broken assets, duration mismatch, clipping, and text overflow', () => {
  const project = createFixtureProject();
  const baseline = validateProduction(project);
  assert.equal(baseline.filter((i) => i.severity === 'error').length, 0);

  const broken = {
    ...project,
    settings: { ...project.settings, masterGainDb: 5, targetDurationSec: 40 },
    scenes: project.scenes.map((s, i) =>
      i === 0
        ? {
            ...s,
            assetBroken: true,
            overlay: {
              ...s.overlay,
              headline: 'This headline is way too long for the safe title margins of the video frame',
            },
          }
        : s
    ),
  };

  const issues = validateProduction(broken);
  assert.ok(issues.some((i) => i.id === 'duration-mismatch' && i.severity === 'error'));
  assert.ok(issues.some((i) => i.id === 'asset-scene-01' && i.severity === 'error'));
  assert.ok(issues.some((i) => i.id === 'audio-clip' && i.severity === 'error'));
  assert.ok(issues.some((i) => i.id === 'text-scene-01' && i.severity === 'warning'));
});

test('computeFittedStageRect strictly preserves 16:9, 9:16, 1:1, and 4:5 across arbitrary viewports and iframes', () => {
  const approxRatio = (w: number, h: number, expected: number) =>
    assert.ok(Math.abs(w / h - expected) < 0.015, `expected ${expected}, got ${w / h} (${w}x${h})`);

  // Desktop 1440x900 with 16:9 frame
  const desk16 = computeFittedStageRect(1440, 900, 1920, 1080, 24);
  assert.ok(desk16.width <= 1392 && desk16.height <= 852);
  approxRatio(desk16.width, desk16.height, 16 / 9);

  // Short wide custom iframe 1280x360 with 16:9 frame (height-constrained, no stretching)
  const shortIframe = computeFittedStageRect(1280, 360, 1920, 1080, 12);
  assert.equal(shortIframe.height, 336);
  approxRatio(shortIframe.width, shortIframe.height, 16 / 9);
  assert.ok(shortIframe.width < 1256);

  // Desktop 1440x900 with vertical 9:16 frame
  const desk916 = computeFittedStageRect(1440, 900, 1080, 1920, 24);
  assert.equal(desk916.height, 852);
  approxRatio(desk916.width, desk916.height, 9 / 16);

  // Mobile 390x844 with 9:16 frame
  const mob916 = computeFittedStageRect(390, 844, 1080, 1920, 12);
  assert.equal(mob916.width, 366);
  approxRatio(mob916.width, mob916.height, 9 / 16);

  // Mobile 390x844 with 16:9 frame
  const mob16 = computeFittedStageRect(390, 844, 1920, 1080, 12);
  assert.equal(mob16.width, 366);
  approxRatio(mob16.width, mob16.height, 16 / 9);

  // 1:1 and 4:5 inside arbitrary container
  const sq = computeFittedStageRect(640, 480, 1080, 1080, 16);
  assert.equal(sq.width, sq.height);
  const fourFive = computeFittedStageRect(640, 480, 1080, 1350, 16);
  approxRatio(fourFive.width, fourFive.height, 4 / 5);

  // Edge cases
  assert.deepEqual(computeFittedStageRect(0, 0, 1920, 1080, 16), { width: 0, height: 0 });
  assert.deepEqual(computeFittedStageRect(20, 20, 1920, 1080, 24), { width: 0, height: 0 });
});

test('resolveStageAspect honors valid query overrides and falls back safely', () => {
  assert.equal(resolveStageAspect('16:9', ''), '16:9');
  assert.equal(resolveStageAspect('16:9', '?aspect=9:16'), '9:16');
  assert.equal(resolveStageAspect('16:9', '?aspect=1:1'), '1:1');
  assert.equal(resolveStageAspect('16:9', '?aspect=4:5'), '4:5');
  assert.equal(resolveStageAspect('16:9', '?aspect=invalid'), '16:9');
});

test('installed video style packs and platform presets resolve and apply cleanly', () => {
  assert.equal(listVideoStyles().length, 12);
  assert.equal(Object.keys(PLATFORM_PRESETS).length, 8);

  assert.equal(resolveStyleByKeyword('make a luxury watch commercial').id, 'luxury-noir');
  assert.equal(resolveStyleByKeyword('bright coffee shop reel').id, 'organic-cafe');
  assert.equal(resolveStyleByKeyword('futuristic AI gaming trailer').id, 'cyber-neon');
  assert.equal(resolveStyleByKeyword('unknown mood').id, 'clean-saas');

  assert.equal(resolvePlatformByKeyword('Instagram reel promo').id, 'instagram-reels');
  assert.equal(resolvePlatformByKeyword('tiktok vertical video').id, 'tiktok');
  assert.equal(resolvePlatformByKeyword('website hero loop').id, 'website-hero');
  assert.equal(resolvePlatformByKeyword('linkedin b2b post').id, 'linkedin-promo');

  const base = createFixtureProject();
  const styled = applyPlatformPresetToProject(applyVideoStyleToProject(base, 'luxury-noir'), 'instagram-reels');
  assert.equal(styled.settings.aspectRatio, '9:16');
  assert.equal(styled.settings.resolution, '1080x1920');
  assert.equal(styled.settings.styleId, 'luxury-noir');
  assert.equal(styled.settings.filmFinish?.letterbox, VIDEO_STYLES['luxury-noir'].filmFinish.letterbox);
  assert.equal(styled.scenes[0].colorGrade, 'noir-contrast');
  assert.equal(styled.scenes[0].transitionIn, 'cut');
  assert.equal(styled.scenes[1].transitionIn, 'dip-black');
  assert.equal(styled.voTrack.voice, 'Charon');
});

test('promptBuilder helpers generate locked prompts, exact frame durations, camera sequences, and SRT/VTT captions', () => {
  const prompt = buildSceneImagePrompt({
    subject: 'Minimal floating news feed cards',
    aspectRatio: '9:16',
    styleDirection: 'Bright porcelain studio minimalism',
    palette: ['#ffffff', '#f6f8fb', '#2563eb'],
    lighting: 'Soft diffused daylight',
    negativeSpace: 'bottom',
  });
  assert.ok(prompt.includes('vertical 9:16 composition'));
  assert.ok(prompt.includes('#2563eb'));
  assert.ok(prompt.includes('no watermark'));

  assert.ok(estimateSpeechDurationSec('') === 0);
  assert.ok(estimateSpeechDurationSec('Post your moments.') > 1);

  const durations = allocateSceneDurations([1, 1, 1], 10, 30);
  assert.equal(durations.length, 3);
  const sum = durations.reduce((acc, d) => acc + d, 0);
  assert.ok(Math.abs(sum - 10) < 0.001, `expected sum 10, got ${sum}`);

  const seq = suggestCameraSequence(5, true);
  assert.equal(seq.length, 5);
  assert.equal(seq[4], 'static');
  assert.notEqual(seq[0], seq[1]);

  const fixture = createFixtureProject();
  const srt = generateSubtitlesSrt(fixture);
  const vtt = generateSubtitlesVtt(fixture);
  assert.ok(srt.includes('1\n00:00:00,400 --> '));
  assert.ok(srt.includes('Every detail, measured carefully.'));
  assert.ok(vtt.startsWith('WEBVTT'));
  assert.ok(vtt.includes('00:00:00.400 --> '));
});

test('recipeCatalog exposes 1,056 unique executable video recipes with keyword search', () => {
  const all = listSkillRecipes();
  assert.equal(all.length, 1056);
  assert.equal(new Set(all.map((r) => r.id)).size, 1056);

  const hits = searchSkillRecipes('instagram reels saas launch', 5);
  assert.equal(hits.length, 5);
  assert.equal(hits[0].platformId, 'instagram-reels');
  assert.equal(hits[0].aspectRatio, '9:16');
  assert.equal(hits[0].cameraMoves[hits[0].cameraMoves.length - 1], 'static');
});

