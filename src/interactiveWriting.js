export function interactiveWritingFollowUp(generated, fallback = '') {
  const clean = typeof generated === 'string'
    ? generated.replace(/\s+/g, ' ').trim().slice(0, 300)
    : '';
  if (clean.length >= 12 && /\?\s*$/.test(clean)) return clean;
  const backup = typeof fallback === 'string' ? fallback.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  return backup || 'Develop your first response further. Give a specific example and explain why it supports your position.';
}
