import test from 'node:test';
import assert from 'node:assert/strict';
import { interactiveSpeakingPrompt, buildInteractiveSpeakingSummary, interactiveSpeakingFollowUp } from '../src/interactiveSpeaking.js';

test('conversation contains six distinct prompts with context-aware progression', () => {
  const responses = ['reduce litter', 'organise a clean-up', 'invite local residents', 'ask local shops for bags', 'measure collected waste'];
  const prompts = [0, 1, 2, 3, 4, 5].map(turn => interactiveSpeakingPrompt(turn, responses));
  assert.match(prompts[0], /What problem would you choose/);
  assert.match(prompts[1], /You mentioned “reduce litter”/);
  assert.match(prompts[2], /Who in your community/);
  assert.match(prompts[3], /resources or support/);
  assert.match(prompts[4], /whether the project had succeeded/);
  assert.match(prompts[5], /improve one part of your plan/);
  assert.equal(new Set(prompts).size, 6);
});

test('audio-only first responses still receive a coherent follow-up', () => {
  assert.match(interactiveSpeakingPrompt(1, ['']), /one practical first step/);
});

test('summary averages all six scores and criteria and deduplicates feedback', () => {
  const evaluations = [60, 70, 80, 90, 75, 85].map((score, index) => ({
    score,
    criteria: { fluency: index + 1 },
    strengths: ['Clear opening', 'Useful detail'],
    improvements: ['Add an example'],
    feedback: 'Turn ' + (index + 1) + ' feedback',
  }));
  const summary = buildInteractiveSpeakingSummary(evaluations);
  assert.equal(summary.score, 77);
  assert.equal(summary.criteria.fluency, 3.5);
  assert.deepEqual(summary.strengths, ['Clear opening', 'Useful detail']);
  assert.deepEqual(summary.improvements, ['Add an example']);
  assert.match(summary.feedback, /Turn 6: 85\/100/);
  assert.match(summary.feedback, /not an official DET score/);
});

test('summary refuses to save incomplete conversations', () => {
  assert.throws(() => buildInteractiveSpeakingSummary([{ score: 100 }]), /six-turn/);
});

test('adaptive follow-up accepts turns two through six only', () => {
  assert.equal(interactiveSpeakingFollowUp(6, { followUpQuestion: 'Final prompt?' }), '');
  assert.equal(interactiveSpeakingFollowUp(5, { followUpQuestion: 'What changed?' }), 'What changed?');
});
