import { createClient } from '@supabase/supabase-js';
import {rateAllowed} from '../server/identity.ts';

// Only an Auth-verified, single-use email token may authorize password setup.
// Do not accept an arbitrary user ID or a signed-in session as recovery proof.
export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') return res.status(405).json({error:'Use POST.'});
  const host = req.headers.host;
  const protocol = /^(localhost|127\.0\.0\.1):/.test(host || '') ? 'http:' : 'https:';
  if (!host || req.headers.origin !== `${protocol}//${host}`) return res.status(403).json({error:'Invalid request origin.'});
  let body: any;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { return res.status(400).json({error:'Invalid request.'}); }
  const { type, tokenHash, password } = body || {};
  if (!['invite','recovery'].includes(type) || typeof tokenHash !== 'string' || !/^[a-zA-Z0-9_-]{32,128}$/.test(tokenHash)
    || typeof password !== 'string' || [...password].length < 12 || Buffer.byteLength(password, 'utf8') > 72)
    return res.status(400).json({error:'Use a valid link and a password of at least 12 characters (maximum 72 UTF-8 bytes).'});
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return res.status(503).json({error:'Password setup is temporarily unavailable.'});
  const options = {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  try {
    const db = createClient(url,service,options);
    if(!await rateAllowed(db,req,'password'))return res.status(429).json({error:'Too many requests. Try again later.'});
    const verifier = createClient(url,anon,options);
    const {data,error} = await verifier.auth.verifyOtp({token_hash:tokenHash,type});
    if (error || !data.user?.id || !data.user.email_confirmed_at) return res.status(error?.status===429?429:400).json({error:'This link is invalid, expired or already used. Request a fresh link.'});
    const {data:saved,error:saveError} = await db.rpc('isomo_set_secure_password',{p_user:data.user.id,p_password:password});
    if (saveError || !saved) return res.status(503).json({error:'Password setup could not be completed. Request a fresh link.'});
    return res.status(200).json({saved:true});
  } catch { return res.status(503).json({error:'Password setup is temporarily unavailable.'}); }
}
