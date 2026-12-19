import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';
import {deliverNotice} from '../server/identity.ts';

// Scheduled worker: retry undelivered lockout notices; stable idempotency keys
// prevent duplicate mail if delivery succeeded but the database write failed.
export default async function handler(req:any,res:any) {
  res.setHeader('Cache-Control','private, no-store');
  const secret=process.env.CRON_SECRET;
  const supplied=Buffer.from(String(req.headers.authorization||''));
  const expected=Buffer.from(`Bearer ${secret||''}`);
  if (!secret || supplied.length!==expected.length || !timingSafeEqual(supplied,expected)) return res.status(401).json({error:'Unauthorized.'});
  if (!['GET','POST'].includes(req.method)) return res.status(405).json({error:'Method not allowed.'});
  const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const mailKey=process.env.RESEND_API_KEY, from=process.env.ISOMO_SECURITY_FROM;
  if (!url||!service||!mailKey||!from) return res.status(503).json({error:'Notification worker not configured.'});
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.from('isomo_security_notifications').select('id,user_id').is('delivered_at',null).order('created_at').limit(50);
  if(error) return res.status(503).json({error:'Queue unavailable.'});
  let sent=0, failed=0;
  for(const event of data||[]) {
    if(await deliverNotice(db,event))sent++;else failed++;
  }
  return res.status(failed?503:200).json({sent,failed});
}
