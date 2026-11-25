import test from 'node:test';
import assert from 'node:assert/strict';
import { recordCheckpointSkillAttempt, resetCheckpointSkillPhase } from '../src/detCheckpointProgress.mjs';

const skillIds = ['reading-a', 'reading-b', 'listening-a', 'writing-a'];

test('old mastery scores do not count as checkpoint attempts', () => {
  const prior = { 'reading-a': 90, 'reading-b': 80, 'listening-a': 75, 'writing-a': 85 };
  const result = recordCheckpointSkillAttempt(prior, 'skills', 'reading-a', skillIds);
  assert.deepEqual(result.progressPatch._det_checkpoint_skill_attempts, ['reading-a']);
  assert.equal(result.nextJourneyStage, null);
});

test('baseline-phase checkpoint advances only after half of distinct skills', () => {
  let progress = {};
  progress = { ...progress, ...recordCheckpointSkillAttempt(progress, 'skills', 'reading-a', skillIds).progressPatch };
  const second = recordCheckpointSkillAttempt(progress, 'skills', 'reading-b', skillIds);
  assert.equal(second.nextJourneyStage, 'midline');
  assert.equal(second.progressPatch._det_checkpoint_skill_attempts.length, 2);
});

test('repeating the same skill does not inflate checkpoint coverage', () => {
  let progress = { _det_checkpoint_phase: 'after-baseline', _det_checkpoint_skill_attempts: ['reading-a'] };
  const repeated = recordCheckpointSkillAttempt(progress, 'skills', 'reading-a', skillIds);
  assert.equal(repeated.progressPatch._det_checkpoint_skill_attempts.length, 1);
  assert.equal(repeated.nextJourneyStage, null);
});

test('after midline, endline requires all distinct skills attempted in the new phase', () => {
  let progress = resetCheckpointSkillPhase({}, 'after-midline');
  for (const id of skillIds.slice(0, -1)) {
    const result = recordCheckpointSkillAttempt(progress, 'skills', id, skillIds);
    progress = { ...progress, ...result.progressPatch };
    assert.equal(result.nextJourneyStage, null);
  }
  const final = recordCheckpointSkillAttempt(progress, 'skills', skillIds.at(-1), skillIds);
  assert.equal(final.nextJourneyStage, 'endline');
});

test('skill attempts are ignored outside the skill-learning stage or for unknown skills', () => {
  assert.deepEqual(recordCheckpointSkillAttempt({}, 'baseline', 'reading-a', skillIds), {
    progressPatch: {}, nextJourneyStage: null,
  });
  assert.deepEqual(recordCheckpointSkillAttempt({}, 'skills', 'unknown', skillIds), {
    progressPatch: {}, nextJourneyStage: null,
  });
});

test('resetting a phase clears its attempts but preserves learner progress', () => {
  const next = resetCheckpointSkillPhase({ 'reading-a': 92, foo: 'bar' }, 'after-baseline');
  assert.equal(next['reading-a'], 92);
  assert.equal(next.foo, 'bar');
  assert.deepEqual(next._det_checkpoint_skill_attempts, []);
  assert.equal(next._det_checkpoint_phase, 'after-baseline');
});
