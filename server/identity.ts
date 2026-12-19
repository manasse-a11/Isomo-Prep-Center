import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export function clients() {
  const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const anon=process.env.SUPABASE_ANON_KEY||process.env.VITE_SUPABASE_ANON_KEY;
  const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!anon||!service) throw new Error('Auth configuration unavailable');
  const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  return {db:createClient(url,service,options),verifier:createClient(url,anon,options)};
}
export function sameOrigin(req:any) {
  const host=req.headers.host;
  const protocol=/^(localhost|127\.0\.0\.1):/.test(host||'')?'http:':'https:';
  return typeof host==='string' && req.headers.origin===`${protocol}//${host}`;
}
export async function rateAllowed(db:any,req:any,purpose:'login'|'password'|'session') {
  // On Vercel use the platform-overwritten header; never trust arbitrary XFF.
  const ip=process.env.VERCEL==='1'?String(req.headers['x-vercel-forwarded-for']||'unknown').split(',')[0].trim():String(req.socket?.remoteAddress||'local');
  const bucket=createHash('sha256').update(ip).digest('hex');
  const {data,error}=await db.rpc('isomo_rate_limit_auth',{p_bucket:bucket,p_purpose:purpose});
  if(error)throw new Error('Rate verification unavailable');
  return data===true;
}
export async function deliverNotice(db:any,event:{id:string,user_id:string}) {
  const mailKey=process.env.RESEND_API_KEY,from=process.env.ISOMO_SECURITY_FROM;
  if(!mailKey||!from)return false;
  try {
    const {data:account,error:lookup}=await db.auth.admin.getUserById(event.user_id);
    if(lookup||!account.user?.email)return false;
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${mailKey}`,'Content-Type':'application/json','Idempotency-Key':`isomo-lockout-${event.id}`},body:JSON.stringify({from,to:[account.user.email],subject:'ISOMO sign-in security notice',text:'Several unsuccessful sign-in attempts triggered a temporary 15-minute lock on your ISOMO account. If this was not you, request a password reset from the official ISOMO site and contact your administrator.'}),signal:AbortSignal.timeout(4000)});
    if(!response.ok)return false;
    const {error:mark}=await db.from('isomo_security_notifications').update({delivered_at:new Date().toISOString()}).eq('id',event.id);
    return !mark;
  } catch {return false;}
}
