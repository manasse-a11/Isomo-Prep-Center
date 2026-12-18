import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audioMime, gradeChoices, handleInteractiveListening, publicScenario } from '../supabase/functions/isomo-api/interactiveListening.mjs';
import { scenarios } from '../supabase/functions/isomo-api/interactiveListeningBank.mjs';
import { createInteractiveListeningDb } from './fixtures/interactiveListeningDb.mjs';

const scenario = scenarios[0];
const id = 'b0ffaf52-759a-45e2-b915-1d10345052ca';
const validAudio = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(600)]).toString('base64');

test('publishes all original scenario metadata with playable clips and no answer keys or transcripts', () => {
  assert.equal(new Set(scenarios.map(s => s.id)).size, 10);
  assert.deepEqual([...new Set(scenarios.map(s => s.segments.length))].sort(), [3, 4]);
  for (const item of scenarios) {
    const data = publicScenario(item);
    assert.deepEqual(Object.keys(data.questions[0]), ['id','prompt','options']);
    const metadata = JSON.stringify(data);
    assert.ok(!metadata.includes(item.summaryPoints[0]));
    for (const segment of item.segments) {
      const clip = readFileSync(new URL('../public/interactive-listening-audio/' + segment.id + '.wav', import.meta.url));
      assert.equal(clip.toString('ascii', 0, 4), 'RIFF');
      assert.equal(clip.toString('ascii', 8, 12), 'WAVE');
      assert.ok(clip.length > 16_000);
      for (const turn of segment.turns) assert.ok(!metadata.includes(turn.text));
    }
  }
});

test('grades complete selections only and validates recording containers', () => {
  assert.equal(gradeChoices(scenario, {}), null);
  const answers = Object.fromEntries(scenario.questions.map(q => [q.id, q.answer]));
  assert.equal(gradeChoices(scenario, answers).score, 100);
  assert.equal(gradeChoices(scenario, { ...answers, q1: (answers.q1 + 1) % 4 }).score, 75);
  assert.equal(gradeChoices(scenario, { ...answers, q1: 4 }), null);
  assert.equal(audioMime(validAudio, 'audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(audioMime(validAudio, 'audio/mp4'), null);
  assert.equal(audioMime('a'.repeat(3_000_000), 'audio/webm'), null);
  assert.equal(audioMime('abcd', 'audio/webm'), null);
});

test('saves, resumes, grades and privately assesses a single attempt', async t => {
  const fixture = createInteractiveListeningDb();
  const user = { id: 'learner' };
  const json = (data, status = 200) => ({ data, status });
  const fail = (message, status = 400) => json({ error: message },status);
  const call = (action, params = {}, learner = user) => handleInteractiveListening({
    route: '/api/interactive-listening/attempt', method: action ? 'POST' : 'GET', body: action ? { id, action, ...params } : {},
    url: new URL('https://test.invalid?id=' + id), db: fixture.db, user: learner, token: 'test-token', json, fail,
  });
  assert.equal((await call('start',{ scenarioId: scenario.id })).status, 200);
  assert.equal((await call('segment',{ segmentId: scenario.segments[1].id })).status, 400);
  await call('segment',{ segmentId: scenario.segments[0].id });
  await call('segment',{ segmentId: scenario.segments[0].id });
  const resumed = (await call(null)).data.attempt;
  assert.equal(resumed.listened, 1);
  assert.equal(resumed.completedAt, null);
  assert.equal(resumed.comprehensionScore, null);
  assert.equal(resumed.feedback, null);
  assert.equal((await call(null,{}, { id: 'other' })).status, 404);
  for (const segment of scenario.segments.slice(1)) await call('segment', { segmentId: segment.id });
  for (const question of scenario.questions) await call('choice', { questionId: question.id, option: question.answer });
  const graded = (await call('quiz')).data.attempt;
  assert.equal(graded.comprehensionScore, 100);
  assert.ok(graded.feedback[0].explanation);
  assert.equal(graded.completedAt, null);
  assert.equal((await call('recording',{ audio: validAudio, mime: 'audio/webm', seconds: 1 })).status, 400);
  const started = (await call('timer')).data.attempt.summaryStartedAt;
  assert.equal((await call('timer')).data.attempt.summaryStartedAt, started);
  assert.equal((await call('recording',{ audio: 'invalid', mime: 'audio/webm', seconds: 1 })).status, 400);
  const saved = (await call('recording',{ audio: validAudio, mime: 'audio/webm', seconds: 1 })).data.attempt;
  assert.equal(saved.summaryStatus, 'pending');
  assert.equal(saved.overall, null);
  assert.ok(!JSON.stringify(saved).includes(validAudio));
  assert.equal(fixture.rows.get(id).recording, validAudio);
  assert.equal((await call('recording',{ audio: validAudio, mime: 'audio/webm', seconds: 2 })).data.attempt.completedAt, saved.completedAt);

  const fetchMock = t.mock.method(globalThis, 'fetch', async (_url, request) => {
    const body = JSON.parse(request.body);
    assert.equal(body.kind, 'listening-summary');
    assert.ok(body.prompt.includes(scenario.summaryPoints[0]));
    assert.equal(body.audio, validAudio);
    return Response.json({ score: 80, assessmentType: 'listening-summary', feedback: 'Test feedback.', criteria: { coverage: 4 }, strengths: [], improvements: [] });
  });
  const assessed = (await call('assess')).data.attempt;
  assert.equal(assessed.summaryStatus, 'assessed');
  assert.equal(assessed.overall, 94);
  await call('assess');
  assert.equal(fetchMock.mock.callCount(), 1);
});
