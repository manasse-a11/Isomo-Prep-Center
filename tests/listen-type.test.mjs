import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { questions } from '../supabase/functions/isomo-api/listenTypeBank.mjs';
import { chooseQuestion, questionMetadata, scoreTranscription } from '../supabase/functions/isomo-api/listenType.mjs';
import { handleListenType } from '../supabase/functions/isomo-api/listenTypeApi.mjs';
import { createListenTypeDb } from './fixtures/listenTypeDb.mjs';

test('WER compares words in order and reports each kind of edit', () => {
  const result = scoreTranscription('Please take a clean plates table now', 'Please put the clean plates on the table.');
  assert.deepEqual(result.counts, { correct: 4, incorrect: 2, missing: 2, extra: 1 });
  assert.equal(result.accuracy, 38);
  assert.equal(scoreTranscription('blue dark', 'dark blue').accuracy, 0);
  assert.equal(scoreTranscription('unrelated words multiplied fourfold', 'Water').accuracy, 0);
  assert.equal(scoreTranscription('The cat sat', 'The cat sat.').accuracy, 100);
  assert.equal(scoreTranscription('We will analyze the behavior.', 'WE’LL analyse the behaviour!').accuracy, 100);
  assert.equal(scoreTranscription('They cant walk yet', "They can't walk yet.").accuracy, 100);
  assert.deepEqual(scoreTranscription('the cat sat', 'The cat sat.').mechanics, [
    'Start the transcription with a capital letter.',
    'Check the ending punctuation in the correct transcription.',
  ]);
  assert.ok(scoreTranscription('We were ready', "We're ready").accuracy < 100);
  assert.equal(scoreTranscription('  …  ', 'A valid sentence.'), null);
  assert.equal(scoreTranscription('y'.repeat(1001), 'A valid sentence.'), null);
});

test('bank has unique, nonempty audio clips and safe delivery metadata', () => {
  assert.equal(new Set(questions.map(question => question.id)).size, 60);
  for (const question of questions) {
    const audio = readFileSync(new URL('../public/listen-type-audio/' + question.id + '.wav', import.meta.url));
    assert.equal(audio.toString('ascii', 0, 4), 'RIFF');
    assert.equal(audio.toString('ascii', 8, 12), 'WAVE');
    assert.ok(audio.length > 32_000);
    assert.ok(!audio.includes(Buffer.from(question.reference)));
    assert.deepEqual(Object.keys(questionMetadata(question)).sort(), ['expectedWords', 'id', 'level', 'maxPlays', 'topic']);
  }
});

test('progression starts at A2, advances after sustained accuracy and adapts after a low result', () => {
  const a2 = chooseQuestion([]);
  assert.equal(a2.level, 'A2');
  const strong = { questionId: a2.id, level: 'A2', accuracy: 100 };
  assert.notEqual(chooseQuestion([strong]).id, a2.id);
  assert.equal(chooseQuestion([{ ...strong, questionId: 'lt-a2-02' }, strong]).level, 'B1');
  assert.equal(chooseQuestion([{ questionId: 'lt-c1-01', level: 'C1', accuracy: 50 }]).level, 'B2');
});

test('question delivery hides reference, validation rejects empty or mismatched attempts, retry saves once', async () => {
  const { db, rows, progress } = createListenTypeDb();
  const user = { id: 'student-a' };
  const json = (data, status = 200) => ({ data, status });
  const fail = (message, status = 400) => json({ error: message }, status);
  const call = (endpoint, method = 'GET', body = {}, identity = user) => handleListenType({
    route: '/api/listen-type/' + endpoint, method, body, db, user: identity, secret: 'test key', json, fail,
  });
  const { data: { question } } = await call('question');
  const reference = questions.find(item => item.id === question.id).reference;
  assert.ok(!JSON.stringify(question).includes(reference));
  const submission = { questionId: question.id, attemptId: question.attemptId, ticket: question.ticket, playsUsed: 1 };
  assert.equal((await call('submit', 'POST', { ...submission, answer: '   ' })).status, 400);
  assert.equal((await call('submit', 'POST', { ...submission, playsUsed: 3, answer: reference })).status, 400);
  assert.equal((await call('submit', 'POST', { ...submission, answer: reference }, { id: 'student-b' })).status, 400);
  assert.equal(rows.size, 0);

  const answer = { ...submission, answer: reference };
  const [first, retry] = await Promise.all([call('submit', 'POST', answer), call('submit', 'POST', answer)]);
  assert.equal(first.data.result.accuracy, 100);
  assert.equal(first.data.result.reference, reference);
  assert.deepEqual(retry, first);
  assert.equal(rows.size, 1);
  assert.equal(progress.get(user.id), 100);
  assert.equal((await call('submit', 'POST', { ...answer, answer: 'different words' })).status, 409);
  const { data: { attempts } } = await call('history');
  assert.equal(attempts[0].questionId, question.id);
  assert.equal(attempts[0].playsUsed, 1);
  assert.ok(attempts[0].completedAt > 0);
  assert.ok(!JSON.stringify(attempts).includes(reference));
  assert.deepEqual((await call('history', 'GET', {}, { id: 'student-b' })).data.attempts, []);
});
