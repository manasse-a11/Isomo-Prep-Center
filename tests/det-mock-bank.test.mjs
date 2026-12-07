import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdaptiveMockBank, DET_MOCK_TASK_TYPES } from '../src/detMockBank.js';

const topics = ['urban transport', 'community libraries', 'renewable energy'];

test('adaptive mock bank includes every DET task family', () => {
  const bank = buildAdaptiveMockBank(topics, 200);
  const types = new Set(bank.map(item => item.type));
  assert.equal(bank.length, 200);
  for (const type of DET_MOCK_TASK_TYPES) assert.ok(types.has(type), 'missing ' + type);
});

test('every generated task has a valid area and difficulty', () => {
  const bank = buildAdaptiveMockBank(topics, 200);
  for (const item of bank) {
    assert.ok(['Reading', 'Listening', 'Writing', 'Speaking'].includes(item.area));
    assert.ok(item.difficulty >= 1 && item.difficulty <= 5);
    assert.ok(item.q && item.id);
  }
});

test('speaking tasks are recordable and photo tasks include an image', () => {
  const bank = buildAdaptiveMockBank(topics, 200);
  for (const item of bank.filter(item => item.area === 'Speaking')) assert.equal(item.open, true);
  for (const type of ['Write About the Photo', 'Speak About the Photo']) {
    const item = bank.find(candidate => candidate.type === type);
    assert.ok(item.imageUrl);
    assert.ok(item.imageAlt);
  }
});

test('interactive writing provides a second-stage prompt', () => {
  const item = buildAdaptiveMockBank(topics, 200).find(candidate => candidate.type === 'Interactive Writing');
  assert.ok(item.followUpPrompt);
});

test('bank rejects invalid inputs', () => {
  assert.throws(() => buildAdaptiveMockBank([], 200));
  assert.throws(() => buildAdaptiveMockBank(topics, 5));
});
