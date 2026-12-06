const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function interactiveSpeakingPrompt(turn, responses = []) {
  const previous = String(responses[turn - 1] || '').trim().replace(/\s+/g, ' ').slice(0, 90);
  if (turn === 0) return 'Your class is planning a community project. What problem would you choose to address, and why?';
  if (turn === 1) return previous
    ? `You mentioned “${previous}”. What is one practical first step your class could take to address this problem?`
    : 'What is one practical first step your class could take to address the problem you chose?';
  if (turn === 2) return 'Who in your community should be involved, and how would you encourage them to participate?';
  return 'How would you know whether the project had succeeded? Describe one challenge you might face and how you would respond.';
}

export function buildInteractiveSpeakingSummary(evaluations) {
  if (!Array.isArray(evaluations) || evaluations.length !== 4) {
    throw new Error('A complete four-turn assessment is required.');
  }
  const score = Math.round(evaluations.reduce((sum, item) => sum + clamp(Number(item.score) || 0, 0, 100), 0) / evaluations.length);
  const criterionNames = Array.from(new Set(evaluations.flatMap(item => Object.keys(item.criteria || {}))));
  const criteria = Object.fromEntries(criterionNames.map(name => [
    name,
    Math.round((evaluations.reduce((sum, item) => sum + Number(item.criteria?.[name] || 0), 0) / evaluations.length) * 10) / 10,
  ]));
  const strengths = Array.from(new Set(evaluations.flatMap(item => item.strengths || []))).slice(0, 4);
  const improvements = Array.from(new Set(evaluations.flatMap(item => item.improvements || []))).slice(0, 4);
  return {
    score,
    criteria,
    strengths,
    improvements,
    feedback: `Four-turn conversation completed. Average practice score: ${score}/100. Individual response scores: ${evaluations.map((item, index) => `Turn ${index + 1}: ${item.score}/100`).join(' · ')}. Each response was assessed separately using the ISOMO speaking rubric; this is practice feedback, not an official DET score.\n\n${evaluations.map((item, index) => `Turn ${index + 1}: ${item.feedback}`).join('\n\n')}`,
  };
}

export function interactiveSpeakingFollowUp(nextTurn, evaluation, responses = []) {
  if (!Number.isInteger(nextTurn) || nextTurn < 1 || nextTurn > 3) return '';
  const generated = String(evaluation?.followUpQuestion || '').trim();
  return generated ? generated.slice(0, 300) : interactiveSpeakingPrompt(nextTurn, responses);
}
