export function hasSpeakingResponse(_answer = '', audioUrl = '') {
  return Boolean(String(audioUrl || '').trim());
}
