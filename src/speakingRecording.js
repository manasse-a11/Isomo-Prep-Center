export function hasSpeakingResponse(answer = '', audioUrl = '') {
  return Boolean(String(answer || '').trim() || String(audioUrl || '').trim());
}
