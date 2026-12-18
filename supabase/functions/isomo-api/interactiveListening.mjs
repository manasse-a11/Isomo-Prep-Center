import { scenarios } from './interactiveListeningBank.mjs';
import { isUuid } from './dms-validation.mjs';

const table = 'isomo_interactive_listening';
const fields = 'id,scenario_id,revision,started_at,updated_at,heard,selections,comprehension_score,summary_started_at,recording_seconds,completed_at,summary_feedback,assessment_started_at';
const defaultAssessmentUrl = 'https://isomo-det-prep-git-main-manasse-1671.vercel.app/api/ai-assess';
const maxAudioLength = 2_650_000;
export const summarySeconds = 90;

export function publicScenario({ id, title, context, level, speakers, objectives, segments, questions }) {
  return {
    id, title, context, level, speakers, objectives,
    segments: segments.map(segment => ({ id: segment.id, title: segment.title, speakers: segment.turns.map(turn => turn.speaker) })),
    questions: questions.map(({ id, prompt, options }) => ({ id, prompt, options })),
  };
}

export function gradeChoices(scenario, selections) {
  if (scenario.questions.some(({ id, options }) => !Number.isInteger(selections[id]) || selections[id] < 0 || selections[id] >= options.length)) return null;
  const feedback = scenario.questions.map(({ id, answer, explanation }) => ({ id, answer, explanation, selected: selections[id] }));
  return { score: Math.round(100 * feedback.filter(row => row.answer === row.selected).length / feedback.length), feedback };
}

export function audioMime(audio, type) {
  if (typeof audio !== 'string' || audio.length < 512 || audio.length > maxAudioLength || audio.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) return null;
  const header = atob(audio.slice(0, 16));
  switch (String(type).toLowerCase().split(';')[0]) {
    case 'audio/webm': return header.startsWith('\x1A\x45\xDF\xA3') ? 'audio/webm' : null;
    case 'audio/ogg': return header.startsWith('OggS') ? 'audio/ogg' : null;
    case 'audio/mp4': return header.slice(4, 8) === 'ftyp' ? 'audio/mp4' : null;
    default: return null;
  }
}

export function listeningReport(row) {
  const scenario = scenarios.find(item => item.id === row.scenario_id);
  const summaryScore = row.summary_score ?? row.summary_feedback?.score ?? null;
  return {
    id: row.id, scenarioId: row.scenario_id, title: scenario?.title || 'Interactive Listening',
    level: scenario?.level || '', listened: row.heard.length, segments: scenario?.segments.length ?? 0,
    comprehensionScore: row.comprehension_score, summaryScore,
    summaryStatus: summaryScore !== null ? 'assessed' : row.completed_at ? 'pending' : 'unfinished',
    overall: summaryScore !== null ? Math.round(row.comprehension_score * .7 + summaryScore * .3) : null,
    startedAt: row.started_at, completedAt: row.completed_at, durationSeconds: row.recording_seconds,
    elapsedSeconds: Math.max(0, Math.round(((row.completed_at ?? row.updated_at) - row.started_at) / 1000)),
  };
}

function publicAttempt(row, scenario) {
  return {
    ...listeningReport(row), heard: row.heard, selections: row.selections,
    summaryStartedAt: row.summary_started_at,
    feedback: row.comprehension_score === null ? null : gradeChoices(scenario, row.selections)?.feedback ?? null,
    summaryFeedback: row.summary_feedback,
  };
}

export async function handleInteractiveListening({ route, method, body, url, db, user, token, assessmentUrl, json, fail }) {
  const owner = () => db.from(table).select(fields).eq('user_id', user.id);
  const send = data => json(data, 200, { 'Cache-Control': 'private, no-store' });
  if (method === 'GET' && route === '/api/interactive-listening') {
    const { data, error } = await owner().order('updated_at', { ascending: false }).limit(40);
    if (error) throw error;
    return send({ scenarios: url.searchParams.has('history') ? [] : scenarios.map(publicScenario), attempts: data.map(listeningReport) });
  }

  const id = method === 'GET' ? url.searchParams.get('id') : body?.id;
  if (!isUuid(id)) return fail('Choose a valid listening attempt.');
  if (method === 'GET' && route === '/api/interactive-listening/recording') {
    const { data, error } = await db.from(table).select('recording,recording_mime').eq('id', id).eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    return data?.recording ? send({ audio: data.recording, mime: data.recording_mime }) : fail('No recording is saved for this attempt.', 404);
  }

  if (method === 'POST' && body.action === 'start') {
    const scenario = scenarios.find(item => item.id === body.scenarioId);
    if (!scenario) return fail('Choose a valid scenario.');
    const { error } = await db.from(table).upsert({ id, user_id: user.id, scenario_id: scenario.id }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw error;
  }

  const { data: attempt, error: readError } = await owner().eq('id', id).maybeSingle();
  if (readError) throw readError;
  if (!attempt) return fail('This listening attempt could not be found.', 404);
  const scenario = scenarios.find(item => item.id === attempt.scenario_id);
  if (!scenario) return fail('This scenario is unavailable.', 404);
  const respond = (row = attempt) => send({ attempt: publicAttempt(row, scenario), serverTime: Date.now() });
  if (method === 'GET' || body.action === 'start') return respond();

  const now = Date.now();
  const update = async (patch, revision = attempt.revision) => {
    const { data, error } = await db.from(table).update({ ...patch, revision: revision + 1, updated_at: Date.now() })
      .eq('id', id).eq('user_id', user.id).eq('revision', revision).select(fields).maybeSingle();
    if (error) throw error;
    return data;
  };
  const save = async patch => {
    const updated = await update(patch);
    return updated ? respond(updated) : fail('This attempt changed elsewhere. Reopen it to continue from the latest saved progress.', 409);
  };

  switch (body.action) {
    case 'segment': {
      if (attempt.heard.includes(body.segmentId)) return respond();
      if (scenario.segments[attempt.heard.length]?.id !== body.segmentId) return fail('Complete the conversation parts in order.');
      return save({ heard: [...attempt.heard, body.segmentId] });
    }
    case 'choice': {
      if (attempt.comprehension_score !== null) return respond();
      const question = scenario.questions.find(item => item.id === body.questionId);
      if (attempt.heard.length !== scenario.segments.length || !question ||
        !Number.isInteger(body.option) || body.option < 0 || body.option >= question.options.length) return fail('Choose one answer after listening to all the parts.');
      return save({ selections: { ...attempt.selections, [question.id]: body.option } });
    }
    case 'quiz': {
      if (attempt.comprehension_score !== null) return respond();
      const scored = gradeChoices(scenario, attempt.selections);
      if (attempt.heard.length !== scenario.segments.length || !scored) return fail('Answer every comprehension question before submitting.');
      return save({ comprehension_score: scored.score });
    }
    case 'timer':
      if (attempt.comprehension_score === null) return fail('Submit the comprehension questions first.');
      return attempt.summary_started_at ? respond() : save({ summary_started_at: now });
    case 'recording': {
      if (attempt.completed_at) return respond();
      const seconds = Number(body.seconds);
      const mime = audioMime(body.audio, body.mime);
      const elapsed = now - attempt.summary_started_at;
      if (!attempt.summary_started_at || !mime || !Number.isFinite(seconds) || seconds < 1 ||
        seconds > summarySeconds || seconds * 1000 > elapsed + 1000) return fail('Submit a valid recording of at least one second from the timed task.');
      return save({ recording: body.audio, recording_mime: mime, recording_seconds: Math.round(seconds), completed_at: now });
    }
    case 'assess': {
      if (!attempt.completed_at) return fail('Save a recording before requesting assessment.');
      if (attempt.summary_feedback || now - (attempt.assessment_started_at || 0) < 30_000) return respond();
      const reserved = await update({ assessment_started_at: now });
      if (!reserved) return respond();
      const { data, error } = await db.from(table).select('recording,recording_mime').eq('id', id).eq('user_id', user.id).single();
      if (error) throw error;
      try {
        const result = await fetch(assessmentUrl || defaultAssessmentUrl, {
          method: 'POST', signal: AbortSignal.timeout(22_000),
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({
            kind: 'listening-summary',
            prompt: 'Summarise the conversation. ' + scenario.context + '\nConversation: ' +
              scenario.segments.flatMap(segment => segment.turns.map(turn => scenario.speakers[turn.speaker] + ': ' + turn.text)).join('\n') +
              '\nKey points for the rubric:\n' + scenario.summaryPoints.join('\n'),
            audio: data.recording, mimeType: data.recording_mime,
          }),
        });
        if (!result.ok) return respond(reserved);
        const feedback = await result.json();
        if (feedback.assessmentType !== 'listening-summary' || !Number.isFinite(feedback.score) || feedback.score < 0 || feedback.score > 100) return respond(reserved);
        return respond(await update({ summary_feedback: {
          score: feedback.score, feedback: feedback.feedback, criteria: feedback.criteria,
          strengths: feedback.strengths, improvements: feedback.improvements,
        } }, reserved.revision) ?? reserved);
      } catch {
        return respond(reserved);
      }
    }
    default: return fail('Choose a valid listening practice action.');
  }
}
