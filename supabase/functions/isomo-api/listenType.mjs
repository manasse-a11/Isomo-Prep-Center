import { levels, questions } from './listenTypeBank.mjs';

export const MAX_ANSWER_LENGTH = 1000;
export const MAX_PLAYS = 2;

const contractions = {
  "aren't": 'are not', "can't": 'can not', cannot: 'can not', cant: 'can not',
  "couldn't": 'could not', "didn't": 'did not', "doesn't": 'does not',
  "don't": 'do not', dont: 'do not', "hadn't": 'had not', "hasn't": 'has not',
  "haven't": 'have not', "i'll": 'i will', "i'm": 'i am', "i've": 'i have',
  "isn't": 'is not', "shouldn't": 'should not', "they'll": 'they will',
  "they're": 'they are', "they've": 'they have', "wasn't": 'was not',
  "we'll": 'we will', "we're": 'we are', "we've": 'we have', "weren't": 'were not',
  "won't": 'will not', wont: 'will not', "wouldn't": 'would not',
  "you'll": 'you will', "you're": 'you are', "you've": 'you have',
};

const spellings = {
  analyse: 'analyze', analysed: 'analyzed', analysing: 'analyzing',
  behaviour: 'behavior', behaviours: 'behaviors', cancelled: 'canceled',
  centre: 'center', colour: 'color', labour: 'labor', licence: 'license',
  neighbours: 'neighbors', neighbour: 'neighbor',
  organise: 'organize', organised: 'organized', practise: 'practice', programme: 'program',
  realised: 'realized', recognise: 'recognize', travelling: 'traveling',
};

function words(text) {
  const tokens = text.normalize('NFKC').toLowerCase().replace(/[‘’ʼ]/g, "'")
    .match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? [];
  return tokens.flatMap(token => {
    if (Object.hasOwn(contractions, token)) return contractions[token].split(' ');
    return [Object.hasOwn(spellings, token) ? spellings[token] : token];
  });
}

function mechanicsNotes(response, reference) {
  const notes = [];
  const firstLetter = text => text.match(/\p{L}/u)?.[0];
  const enteredFirst = firstLetter(response);
  const expectedFirst = firstLetter(reference);
  if (enteredFirst && expectedFirst && enteredFirst === expectedFirst.toLowerCase() && enteredFirst !== expectedFirst) {
    notes.push('Start the transcription with a capital letter.');
  }
  const ending = text => text.trim().match(/[.!?](?=[”"’']?$)/u)?.[0];
  const expectedEnding = ending(reference);
  if (expectedEnding && expectedEnding !== ending(response)) {
    notes.push('Check the ending punctuation in the correct transcription.');
  }
  return notes;
}

export function scoreTranscription(response, reference) {
  const actual = words(response);
  const expected = words(reference);
  if (!actual.length || response.length > MAX_ANSWER_LENGTH || !expected.length) return null;

  // Levenshtein alignment. Among equal-cost paths, keep the most matched words.
  const rows = Array.from({ length: expected.length + 1 }, () => []);
  rows[0][0] = { cost: 0, matches: 0 };
  for (let i = 1; i <= expected.length; i++) rows[i][0] = { cost: i, matches: 0, kind: 'missing' };
  for (let j = 1; j <= actual.length; j++) rows[0][j] = { cost: j, matches: 0, kind: 'extra' };
  for (let i = 1; i <= expected.length; i++) {
    for (let j = 1; j <= actual.length; j++) {
      const diagonal = rows[i - 1][j - 1];
      const missing = rows[i - 1][j];
      const extra = rows[i][j - 1];
      const same = expected[i - 1] === actual[j - 1];
      const candidates = [
        { cost: diagonal.cost + Number(!same), matches: diagonal.matches + Number(same), kind: same ? 'correct' : 'incorrect' },
        { cost: missing.cost + 1, matches: missing.matches, kind: 'missing' },
        { cost: extra.cost + 1, matches: extra.matches, kind: 'extra' },
      ];
      rows[i][j] = candidates.reduce((best, step) =>
        step.cost < best.cost || (step.cost === best.cost && step.matches > best.matches) ? step : best);
    }
  }

  const counts = { correct: 0, incorrect: 0, missing: 0, extra: 0 };
  const alignment = [];
  let i = expected.length;
  let j = actual.length;
  while (i || j) {
    const { kind } = rows[i][j];
    const expectedWord = kind === 'extra' ? null : expected[--i];
    const enteredWord = kind === 'missing' ? null : actual[--j];
    alignment.push({ kind, expected: expectedWord, entered: enteredWord });
    counts[kind]++;
  }

  const errors = rows[expected.length][actual.length].cost;
  const accuracy = Math.round(Math.max(0, 1 - errors / expected.length) * 100);
  const feedback = errors === 0
    ? 'You captured every word in order.'
    : counts.missing >= Math.max(counts.incorrect, counts.extra)
      ? 'Listen for the omitted words, especially short words between stressed syllables.'
      : counts.extra > counts.incorrect
        ? 'Check where extra words slipped in. Listen for the exact word sequence.'
        : 'Compare the highlighted replacements, paying attention to spelling, word endings and order.';

  return { accuracy, counts, alignment: alignment.reverse(), feedback, mechanics: mechanicsNotes(response, reference) };
}

export function chooseQuestion(recent) {
  const latest = recent[0];
  let levelIndex = latest ? Math.max(0, levels.indexOf(latest.level)) : 0;
  if (latest?.accuracy < 60) levelIndex--;
  else if (latest?.accuracy >= 90 && recent[1]?.level === latest.level && recent[1].accuracy >= 90) levelIndex++;

  const level = levels[Math.max(0, Math.min(levels.length - 1, levelIndex))];
  const pool = questions.filter(question => question.level === level);
  const unseen = pool.find(question => !recent.some(attempt => attempt.questionId === question.id));
  if (unseen) return unseen;
  return pool.reduce((oldest, question) =>
    recent.findIndex(attempt => attempt.questionId === question.id) >
    recent.findIndex(attempt => attempt.questionId === oldest.id) ? question : oldest);
}

export function questionMetadata(question) {
  const { id, level, topic, expectedWords } = question;
  return { id, level, topic, expectedWords, maxPlays: MAX_PLAYS };
}
