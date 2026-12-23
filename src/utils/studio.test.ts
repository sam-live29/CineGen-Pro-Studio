import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTimecode,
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
} from './timelineOps';
import { validateProduction } from './validation';
import { createDefaultProject } from '../data/defaultProject';

test('formatTimecode formats exact SMPTE frames at 24fps and 30fps', () => {
  assert.equal(formatTimecode(0, 24), '00:00:00:00');
  assert.equal(formatTimecode(1.5, 24), '00:00:01:12');
  assert.equal(formatTimecode(65.25, 24), '00:01:05:06');
  assert.equal(formatTimecode(10.5, 30), '00:00:10:15');
  assert.equal(snapToFrame(1.03, 24), 1.0416666666666667);
});

test('computeSceneRanges and findSceneAtTime map exact offsets', () => {
  const project = createDefaultProject();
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
  const original = createDefaultProject();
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
  const project = createDefaultProject();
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
  const project = createDefaultProject();
  const goodFit = evaluateVoiceoverFit(project.scenes[0]);
  assert.equal(goodFit.status, 'ok');

  const overloaded = {
    ...project.scenes[0],
    durationSec: 2,
    voiceover: {
      ...project.scenes[0].voiceover,
      script: 'This sentence contains far too many words to speak clearly inside a two second cut without rushing the narrator unnaturally.',
      actualDurationSec: undefined,
    },
  };
  assert.equal(evaluateVoiceoverFit(overloaded).status, 'overflow');
});

test('music auto-ducking reduces bed level during active voiceover', () => {
  const project = createDefaultProject();
  const gainQuiet = computeMusicGainAtTime(project, 0.1); // during fade-in
  const gainDuringVo = computeMusicGainAtTime(project, 2.0); // inside scene 1 VO
  const gainNoDuck = computeMusicGainAtTime(
    { ...project, voTrack: { ...project.voTrack, duckingDb: 0 } },
    2.0
  );
  assert.ok(gainQuiet < gainNoDuck);
  assert.ok(gainDuringVo < gainNoDuck);
});

test('validateProduction catches broken assets, duration mismatch, clipping, and text overflow', () => {
  const project = createDefaultProject();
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
