import { levels, questions } from './listenTypeBank.mjs';
import { chooseQuestion, MAX_ANSWER_LENGTH, MAX_PLAYS, questionMetadata, scoreTranscription } from './listenType.mjs';
import { isUuid } from './dms-validation.mjs';

const skill = 'listen-type';
const encoder = new TextEncoder();
const toHex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const attemptMessage = (userId, attemptId, questionId) => encoder.encode([skill, userId, attemptId, questionId].join(':'));

export function listenTypeAttempt(row) {
  if (!row || row.skill !== skill || row.activityType !== 'skill_practice') return null;
  try {
    const details = JSON.parse(row.details);
    if (!/^lt-(?:a2|b1|b2|c1)-\d{2}$/.test(details.questionId) || !levels.includes(details.level) || typeof row.score !== 'number') return null;
    return {
      id: row.id,
      questionId: details.questionId,
      level: details.level,
      accuracy: row.score,
      completedAt: row.createdAt,
      playsUsed: details.playsUsed,
      counts: details.counts,
    };
  } catch {
    return null;
  }
}

export async function handleListenType({ route, method, body, db, user, secret, json, fail }) {
  const attempts = () => db.from('isomo_activity').select('id,activityType,skill,score,details,createdAt')
    .eq('userId', user.id).eq('activityType', 'skill_practice').eq('skill', skill);
  const cacheHeaders = { 'Cache-Control': 'private, no-store' };
  const sign = () => crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

  if (method === 'GET') {
    const { data, error } = await attempts().order('createdAt', { ascending: false }).order('id').limit(120);
    if (error) throw error;
    const recent = (data ?? []).map(listenTypeAttempt).filter(Boolean);
    if (route === '/api/listen-type/history') return json({ attempts: recent.slice(0, 20) }, 200, cacheHeaders);

    const question = chooseQuestion(recent);
    const attemptId = crypto.randomUUID();
    const ticket = toHex(await crypto.subtle.sign('HMAC', await sign(), attemptMessage(user.id, attemptId, question.id)));
    return json({ question: { ...questionMetadata(question), attemptId, ticket } }, 200, cacheHeaders);
  }

  const { questionId, attemptId, ticket, answer, playsUsed } = body ?? {};
  const question = questions.find(item => item.id === questionId);
  if (!question || typeof attemptId !== 'string' || !isUuid(attemptId) || typeof ticket !== 'string' || !/^[a-f0-9]{64}$/.test(ticket)) {
    return fail('Load a question before submitting an answer.');
  }
  const signature = Uint8Array.from(ticket.match(/../g), value => parseInt(value, 16));
  if (!await crypto.subtle.verify('HMAC', await sign(), signature, attemptMessage(user.id, attemptId, questionId))) {
    return fail('This question session has expired. Open the activity again.');
  }
  if (!Number.isInteger(playsUsed) || playsUsed < 1 || playsUsed > MAX_PLAYS) {
    return fail('Listen to the audio before submitting.');
  }
  if (typeof answer !== 'string' || answer.length > MAX_ANSWER_LENGTH) {
    return fail('Enter a transcription of up to 1,000 characters.');
  }
  const score = scoreTranscription(answer, question.reference);
  if (!score) return fail('Enter the words you heard before submitting.');

  const id = user.id + '_lt_' + attemptId;
  const digest = toHex(await crypto.subtle.digest('SHA-256', encoder.encode(answer)));
  const details = JSON.stringify({ questionId, level: question.level, playsUsed, counts: score.counts, digest });
  const { error: saveError } = await db.rpc('isomo_record_listen_type', {
    p_id: id,
    p_user_id: user.id,
    p_name: user.user_metadata?.full_name || user.email || 'Student',
    p_score: score.accuracy,
    p_details: details,
    p_created_at: Date.now(),
  });
  if (saveError) throw saveError;

  // Retrying an interrupted response returns the original result for this attempt ID.
  const { data: saved, error: readError } = await attempts().eq('id', id).single();
  if (readError) throw readError;
  const attempt = listenTypeAttempt(saved);
  if (!attempt || attempt.questionId !== questionId || JSON.parse(saved.details).digest !== digest) {
    return fail('An answer was already saved for this question. Open a new question to try again.', 409);
  }
  return json({ result: { ...score, answer, reference: question.reference, attempt } }, 200, cacheHeaders);
}
