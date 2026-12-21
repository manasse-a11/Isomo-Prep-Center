export const wordsIn = (text) => typeof text === 'string' ? (text.replace(/^\s*(?:First response|Follow-up response):\s*/gim, '').match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length : 0;

export function writingTotals(assessments, activities) {
  let words = 0, timedWords = 0, seconds = 0;
  const add = (count, elapsed) => {
    if (!Number.isInteger(count) || count < 1 || count > 100000) return;
    words += count;
    if (Number.isFinite(elapsed) && elapsed > 0 && elapsed <= 86400) {
      timedWords += count;
      seconds += elapsed;
    }
  };
  for (const report of assessments) for (const item of Array.isArray(report.items) ? report.items : []) {
    if (item?.area === 'Writing') add(wordsIn(item.response), item.writingSeconds);
  }
  for (const activity of activities) {
    try { const entry = JSON.parse(activity.details); add(entry.words, entry.seconds); } catch { /* Ignore legacy or malformed entries. */ }
  }
  return { words, timedWords, seconds, pace: seconds ? Math.round(timedWords * 3600 / seconds) : null };
}

export function languageCourseProgress(progress) {
  const names = {rw:'Kinyarwanda',sw:'Swahili',fr:'French',es:'Spanish','zh-Hans':'Chinese (Mandarin)'};
  return Object.entries(names).map(([code,title])=>{
    const attempted = new Set(Object.entries(progress||{}).filter(([key,attempts])=>key.startsWith(code+':')&&Array.isArray(attempts)&&attempts.length>0).map(([key])=>Number(key.split(':')[1])).filter(n=>Number.isInteger(n)&&n>=1&&n<=100));
    const nextLevel=Array.from({length:100},(_,i)=>i+1).find(n=>!attempted.has(n))||null;
    return {code,title,completed:attempted.size,total:100,nextLevel};
  });
}

export function normalizeCourse(input) {
  const str = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
  const title = str(input.title, 140), pathway = str(input.pathway, 100);
  if (!title || !pathway || !Array.isArray(input.outcomes) || !input.outcomes.length || input.outcomes.length > 100) return null;
  const outcomes = input.outcomes.map(o => ({ title: str(o?.title, 200), verified: o?.verified === true }));
  if (outcomes.some(o => !o.title) || new Set(outcomes.map(o => o.title.toLowerCase())).size !== outcomes.length) return null;
  const due_date = input.due_date || null;
  if (due_date && (typeof due_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(due_date) || !Number.isFinite(Date.parse(due_date)) || new Date(due_date).toISOString().slice(0,10) !== due_date)) return null;
  const portfolio_url = str(input.portfolio_url, 2000), portfolio_title = str(input.portfolio_title, 180);
  if (portfolio_url && (!portfolio_title || !/^https:\/\//i.test(portfolio_url))) return null;
  const word_target = Number(input.word_target || 0);
  if (!Number.isInteger(word_target) || word_target < 0 || word_target > 1000000) return null;
  const destination = ['DET','SAT World','Projects','Learning library','Language Learning','Study toolkit'].includes(input.destination) ? input.destination : 'DET';
  return {title,pathway,milestone:str(input.milestone,240),due_date,outcomes,feedback:str(input.feedback,2000),revision_requested:input.revision_requested===true,portfolio_title,portfolio_url,word_target,destination};
}
