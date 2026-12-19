import {clients,sameOrigin,rateAllowed,deliverNotice} from '../server/identity.ts';
import {issueSession} from './session.ts';

export default async function handler(req:any,res:any) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Vercel-CDN-Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Use POST.'});
  if(!sameOrigin(req))return res.status(403).json({error:'Invalid request origin.'});
  let body:any;
  try {body=typeof req.body==='string'?JSON.parse(req.body):req.body;} catch {return res.status(400).json({error:'Invalid sign-in request.'});}
  const email=typeof body?.email==='string'?body.email.trim().toLowerCase():'';
  const password=body?.password;
  const denied=()=>res.status(401).json({error:'Sign-in unavailable. Check your credentials or try again later. Use password recovery if needed.'});
  try {
    const {db,verifier}=clients();
    if(!await rateAllowed(db,req,'login'))return res.status(429).json({error:'Too many requests. Try again later.'});
    if(!email||email.length>254||typeof password!=='string'||Buffer.byteLength(password,'utf8')>72||!password)return denied();
    const {data:checked,error}=await db.rpc('isomo_verify_app_password',{p_email:email,p_password:password});
    if(error)throw new Error('Password verification unavailable');
    if(!checked?.ok){
      if(checked?.noticeId){
        const {data:notice}=await db.from('isomo_security_notifications').select('id,user_id').eq('id',checked.noticeId).maybeSingle();
        if(notice)await deliverNotice(db,notice);
      }
      return denied();
    }
    // Trusted server generates and consumes the provider OTP itself. No email
    // is sent, and no provider token is returned until the DB binds this login.
    const {data:link,error:linkError}=await db.auth.admin.generateLink({type:'magiclink',email});
    if(linkError||link.user?.id!==checked.userId||!link.properties?.hashed_token)throw new Error('Provider session unavailable');
    const {data,error:verifyError}=await verifier.auth.verifyOtp({token_hash:link.properties.hashed_token,type:'magiclink'});
    if(verifyError||data.user?.id!==checked.userId||!data.user.email_confirmed_at||!data.session)throw new Error('Provider session unavailable');
    const claims=JSON.parse(Buffer.from(data.session.access_token.split('.')[1],'base64url').toString('utf8'));
    if(!/^[0-9a-f-]{36}$/i.test(claims.session_id||''))throw new Error('Provider session unavailable');
    const {data:bound,error:bindError}=await db.rpc('isomo_bind_login_session',{p_ticket:checked.ticket,p_user:checked.userId,p_session_id:claims.session_id});
    if(bindError||bound!==true)throw new Error('Session verification unavailable');
    return issueSession(res,data.session);
  } catch {return res.status(503).json({error:'Sign-in is temporarily unavailable. Please try again.'});}
}
