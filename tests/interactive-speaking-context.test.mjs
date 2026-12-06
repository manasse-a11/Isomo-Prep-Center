import test from 'node:test';
import assert from 'node:assert/strict';
import { interactiveSpeakingPrompt, interactiveSpeakingFollowUp, buildInteractiveSpeakingSummary } from '../src/interactiveSpeaking.js';

test('conversation begins with a clear opening prompt and four distinct follow-ups', () => {
  const prompts = [0, 1, 2, 3].map(turn => interactiveSpeakingPrompt(turn, ['reduce litter']));
  assert.match(prompts[0], /What problem would you choose/);
  assert.match(prompts[1], /You mentioned “reduce litter”/);
  assert.match(prompts[2], /Who in your community/);
  assert.match(prompts[3], /How would you know whether the project had succeeded/);
  assert.equal(new Set(prompts).size, 4);
});

test('audio-only first responses still receive a coherent follow-up prompt', () => {
  assert.match(interactiveSpeakingPrompt(1, ['']), /one practical first step/);
});

test('summary averages all four scores and criteria and deduplicates feedback', () => {
  const evaluations = [
    { score: 60, criteria: { fluency: 2 }, strengths: ['Clear opening'], improvements: ['Add an example'], feedback: 'Turn one feedback' },
    { score: 70, criteria: { fluency: 3 }, strengths: ['Clear opening'], improvements: ['Use transitions'], feedback: 'Turn two feedback' },
    { score: 80, criteria: { fluency: 4 }, strengths: ['Good detail'], improvements: ['Add an example'], feedback: 'Turn three feedback' },
    { score: 90, criteria: { fluency: 5 }, strengths: ['Strong ending'], improvements: ['Check verb tense'], feedback: 'Turn four feedback' },
  ];
  const summary = buildInteractiveSpeakingSummary(evaluations);
  assert.equal(summary.score, 75);
  assert.equal(summary.criteria.fluency, 3.5);
  assert.deepEqual(summary.strengths, ['Clear opening', 'Good detail', 'Strong ending']);
  assert.deepEqual(summary.improvements, ['Add an example', 'Use transitions', 'Check verb tense']);
  assert.match(summary.feedback, /Turn 4: 90\/100/);
  assert.match(summary.feedback, /not an official DET score/);
});

test('summary refuses to save incomplete conversations', () => {
  assert.throws(() => buildInteractiveSpeakingSummary([{ score: 100 }]), /four-turn/);
});

test('context-aware model follow-up is preferred over the generic fallback', () => {
  const generated = 'You suggested a recycling campaign. How could you persuade classmates to join?';
  assert.equal(interactiveSpeakingFollowUp(2, { followUpQuestion: generated }, ['recycling campaign']), generated);
});

test('unavailable contextual follow-up falls back safely to a coherent prompt', () => {
  assert.match(interactiveSpeakingFollowUp(1, {}, ['reduce litter']), /You mentioned “reduce litter”/);
  assert.equal(interactiveSpeakingFollowUp(4, { followUpQuestion: 'invalid' }, []), '');
});
