import { Buffer } from 'node:buffer';
import {clients,rateAllowed} from '../server/identity.ts';

const accessCookie = '__Host-isomo-access';
const refreshCookie = '__Host-isomo-refresh';
const refreshMarker = 'isomo-http-only-session';
const refreshExpirySeconds = 30 * 24 * 60 * 60;

function cookie(name: string, value: string, maxAge: number) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function readCookie(raw: string, name: string) {
  const field = raw.split(';').map(part => part.trim()).find(part => part.startsWith(name + '='));
  try { return field ? decodeURIComponent(field.slice(name.length + 1)) : ''; } catch { return ''; }
}

function remainingSeconds(token: string) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return Math.max(0, Math.floor(Number(payload.exp) - Date.now() / 1000));
  } catch { return 0; }
}

function sameOrigin(req: any) {
  const host = req.headers.host;
  if (typeof host !== 'string' || typeof req.headers.origin !== 'string') return false;
  const protocol = host.startsWith('localhost:') || host.startsWith('127.0.0.1:') ? 'http:' : 'https:';
  return req.headers.origin === protocol + '//' + host;
}

export function issueSession(res:any,session:any) {
  const expiresIn=remainingSeconds(session.access_token);
  if(!expiresIn||typeof session.refresh_token!=='string'||!session.user?.id) return res.status(503).json({error:'Session verification is temporarily unavailable.'});
  res.setHeader('Set-Cookie',[cookie(accessCookie,session.access_token,expiresIn),cookie(refreshCookie,session.refresh_token,refreshExpirySeconds)]);
  return res.status(200).json({access_token:session.access_token,refresh_token:refreshMarker,expires_in:expiresIn,token_type:'bearer',user:session.user});
}
async function activeSession(url:string,key:string,token:string) {
  const response=await fetch((url.endsWith('/') ? url.slice(0,-1) : url)+'/rest/v1/rpc/isomo_active_session',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(8000)});
  if(response.status>=500||response.status===429)throw new Error('Session unavailable');
  return response.ok&&await response.json()===true;
}
export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST for session requests.' });
  }
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Session requests must come from the ISOMO site.' });
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
  catch { return res.status(400).json({ error: 'Invalid session request.' }); }
  const action = body?.action;
  const rawCookie = typeof req.headers.cookie === 'string' ? req.headers.cookie : '';
  const savedAccess = readCookie(rawCookie, accessCookie);
  const savedRefresh = readCookie(rawCookie, refreshCookie);
  const clear = () => res.setHeader('Set-Cookie', [cookie(accessCookie, '', 0), cookie(refreshCookie, '', 0)]);

  if (action === 'clear') {
    clear();
    return res.status(200).json({ cleared: true });
  }
  if (!url || !key) return res.status(503).json({ error: 'Session verification is temporarily unavailable.' });
  const provider = url.replace(/\/$/, '') + '/auth/v1';
  if (!['adopt', 'restore', 'refresh'].includes(action)) return res.status(400).json({ error: 'Invalid session request.' });

  try {
    if(!await rateAllowed(clients().db,req,'session'))return res.status(429).json({error:'Too many requests. Try again later.'});
    const seconds = remainingSeconds(savedAccess);
    if (action === 'restore' && savedAccess && seconds > 60) {
      const response = await fetch(provider + '/user', {
        headers: { apikey: key, Authorization: 'Bearer ' + savedAccess },
        signal: AbortSignal.timeout(8_000),
      });
      if (response.ok) {
        const user = await response.json();
        if(!await activeSession(url,key,savedAccess)){clear();return res.status(401).json({error:'Sign in to continue.'});}
        return res.status(200).json({ access_token: savedAccess, refresh_token: refreshMarker, expires_in: seconds, token_type: 'bearer', user });
      }
      if (response.status >= 500 || response.status === 429) {
        return res.status(503).json({ error: 'Session verification is temporarily unavailable.' });
      }
    }
    const refreshToken = action === 'adopt' ? body?.refreshToken : savedRefresh;
    if (typeof refreshToken !== 'string' || !refreshToken || refreshToken.length > 2048 || refreshToken === refreshMarker) {
      return res.status(401).json({ error: 'Sign in to continue.' });
    }
    const response = await fetch(provider + '/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      if ([400, 401, 403].includes(response.status) && action !== 'adopt') clear();
      return res.status(response.status === 429 ? 429 : response.status >= 500 ? 503 : 401)
        .json({ error: 'The session could not be renewed.' });
    }
    const session = await response.json();
    if(typeof session.access_token!=='string'||!await activeSession(url,key,session.access_token)) {
      if(action!=='adopt')clear();
      return res.status(401).json({error:'Sign in to continue.'});
    }
    return issueSession(res,session);
  } catch {
    return res.status(503).json({ error: 'Session verification is temporarily unavailable.' });
  }
}
