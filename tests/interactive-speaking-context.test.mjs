import test from 'node:test';
import assert from 'node:assert/strict';
import { interactiveSpeakingFollowUp } from '../src/interactiveSpeaking.js';

test('context-aware model follow-up is preferred over the generic fallback', () => {
  const generated = 'You suggested a recycling campaign. How could you persuade classmates to join?';
  assert.equal(interactiveSpeakingFollowUp(2, { followUpQuestion: generated }, ['recycling campaign']), generated);
});

test('unavailable contextual follow-up falls back safely to a coherent prompt', () => {
  assert.match(interactiveSpeakingFollowUp(1, {}, ['reduce litter']), /You mentioned “reduce litter”/);
  assert.equal(interactiveSpeakingFollowUp(4, { followUpQuestion: 'invalid' }, []), 'What resources or support would your project need, and where could you find them?');
  assert.equal(interactiveSpeakingFollowUp(6, { followUpQuestion: 'invalid' }, []), '');
});
