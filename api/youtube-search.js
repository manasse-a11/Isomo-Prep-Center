export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'YouTube search has not been configured yet. Add YOUTUBE_API_KEY to the Vercel project environment variables, then redeploy.' });
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 180) : '';
  if (!q) return res.status(400).json({ error: 'A search topic is required.' });
  try {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.search = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      maxResults: '12',
      safeSearch: 'moderate',
      q,
      key: apiKey
    }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    const data = await response.json();
    if (!response.ok) {
      const message = data?.error?.message || 'YouTube could not complete the search.';
      return res.status(response.status === 403 ? 502 : response.status).json({ error: message });
    }
    const items = (data.items || []).filter(item => item?.id?.videoId && item?.snippet).map(item => ({
      id: item.id.videoId,
      title: item.snippet.title,
      channelTitle: item.snippet.channelTitle,
      thumbnail: item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url || ''
    }));
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ items });
  } catch {
    return res.status(502).json({ error: 'Could not reach YouTube. Please try again shortly.' });
  }
}
