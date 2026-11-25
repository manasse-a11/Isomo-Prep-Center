import test from 'node:test';
import assert from 'node:assert/strict';
import { recordCheckpointSkillAttempt, resetCheckpointSkillPhase } from '../src/detCheckpointProgress.mjs';

const skills = ['read', 'listen', 'write', 'speak'];

test('baseline attempts count distinct skills only', () => {
  let progress = resetCheckpointSkillPhase({ read: 100, listen: 90 }, 'after-baseline');
  let result = recordCheckpointSkillAttempt(progress, 'skills', 'read', skills);
  assert.equal(result.nextJourneyStage, null);
  result = recordCheckpointSkillAttempt({ ...progress, ...result.progressPatch }, 'skills', 'read', skills);
  assert.equal(result.progressPatch._det_checkpoint_skill_attempts.length, 1);
  result = recordCheckpointSkillAttempt({ ...progress, ...result.progressPatch }, 'skills', 'listen', skills);
  assert.equal(result.nextJourneyStage, 'midline');
});

test('midline requires every distinct skill', () => {
  let progress = resetCheckpointSkillPhase({}, 'after-midline');
  for (const skill of skills.slice(0, -1)) {
    const result = recordCheckpointSkillAttempt(progress, 'skills', skill, skills);
    assert.equal(result.nextJourneyStage, null);
    progress = { ...progress, ...result.progressPatch };
  }
  const final = recordCheckpointSkillAttempt(progress, 'skills', skills[3], skills);
  assert.equal(final.nextJourneyStage, 'endline');
});

test('phase reset clears prior attempts', () => {
  const reset = resetCheckpointSkillPhase({ _det_checkpoint_skill_attempts: skills }, 'after-midline');
  assert.deepEqual(reset._det_checkpoint_skill_attempts, []);
  assert.equal(reset._det_checkpoint_phase, 'after-midline');
});

test('invalid skills and non-skill stages do not advance', () => {
  assert.equal(recordCheckpointSkillAttempt({}, 'skills', 'unknown', skills).nextJourneyStage, null);
  assert.equal(recordCheckpointSkillAttempt({}, 'baseline', 'read', skills).nextJourneyStage, null);
});
