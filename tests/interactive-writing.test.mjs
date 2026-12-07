import test from 'node:test';
import assert from 'node:assert/strict';
import { interactiveWritingFollowUp } from '../src/interactiveWriting.js';

test('uses a relevant generated question when it is valid', () => {
  assert.equal(
    interactiveWritingFollowUp('You mentioned public transport. How would your proposal help students in rural areas?'),
    'You mentioned public transport. How would your proposal help students in rural areas?'
  );
});

test('falls back when the assessor returns no usable question', () => {
  assert.equal(
    interactiveWritingFollowUp('', 'Give a specific example that supports your position.'),
    'Give a specific example that supports your position.'
  );
});

test('uses a safe default when both prompts are missing', () => {
  assert.match(interactiveWritingFollowUp(null), /specific example/);
});

test('limits generated follow-up length', () => {
  const result = interactiveWritingFollowUp('What do you think? ' + 'Explain this further. '.repeat(30));
  assert.ok(result.length <= 300);
});
