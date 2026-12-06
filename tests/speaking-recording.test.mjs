import test from 'node:test';
import assert from 'node:assert/strict';
import { hasSpeakingResponse } from '../src/speakingRecording.js';

test('a completed audio recording can be submitted without typed text', () => {
  assert.equal(hasSpeakingResponse('', 'blob:https://isomo.example/recording'), true);
});

test('typed speaking answers cannot be submitted as speaking evidence', () => {
  assert.equal(hasSpeakingResponse('  I can see students planting a tree.  ', ''), false);
});

test('empty or whitespace-only responses cannot be submitted', () => {
  assert.equal(hasSpeakingResponse('   ', ''), false);
});
