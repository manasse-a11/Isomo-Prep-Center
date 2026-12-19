import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
// Run ONLY against the disposable CI Supabase project. No real emails or users.
const base=process.env.API_URL,anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
assert(base?.startsWith('http://127.0.0.1:'),'Refusing non-local Auth integration test');
assert(anon&&service,'Missing local fixture keys');
const email='identity-provider-admin@example.test',password='CI test password 123',updated='CI reset password 456';
async function post(path,body,key=anon,token=key,expected=true){
 const r=await fetch(base+path,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(expected&&!r.ok){const detail=await r.json().catch(()=>({}));throw new Error(`Provider fixture ${path} (${body.type||""}) failed (${r.status}): ${detail.error_code||detail.code||""} ${detail.msg||detail.message||""}`);}
 if(!expected){assert(!r.ok,`Unexpected successful ${path}`);return null;}
 return r.json();
}
const rpc=(name,body,key=service,token=key)=>post('/rest/v1/rpc/'+name,body,key,token);
const generate=type=>post('/auth/v1/admin/generate_link',{type,email},service);
const verify=(link,type,expected=true)=>post('/auth/v1/verify',{token_hash:link.hashed_token,type},anon,anon,expected);
function sessionId(token){return JSON.parse(Buffer.from(token.split('.')[1],'base64url')).session_id;}
function totp(secret){
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let acc=0,bits=0;const bytes=[];
 for(const ch of secret.toUpperCase().replace(/=+$/,'')){const n=alphabet.indexOf(ch);assert(n>=0);acc=(acc<<5)|n;bits+=5;if(bits>=8){bits-=8;bytes.push((acc>>bits)&255);}}
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const digest=createHmac('sha1',Buffer.from(bytes)).update(counter).digest();const o=digest[digest.length-1]&15;
 return String((digest.readUInt32BE(o)&0x7fffffff)%1000000).padStart(6,'0');
}
await post('/auth/v1/signup',{email:'uninvited-provider@example.test',password},anon,anon,false);
const invitation=await generate('invite');const invited=await verify(invitation,'invite');const uid=invited.user.id;
assert(invited.user.email_confirmed_at);await verify(invitation,'invite',false);
assert.equal(await rpc('isomo_active_session',{},anon,invited.access_token),false,'Invite session must not grant app access');
assert.equal(await rpc('isomo_set_secure_password',{p_user:uid,p_password:password}),true);
await post('/auth/v1/token?grant_type=password',{email,password},anon,anon,false);
const checked=await rpc('isomo_verify_app_password',{p_email:email,p_password:password});assert(checked.ok);
const login=await verify(await generate('magiclink'),'magiclink');
assert.equal(await rpc('isomo_active_session',{},anon,login.access_token),false);
assert.equal(await rpc('isomo_bind_login_session',{p_ticket:checked.ticket,p_user:uid,p_session_id:sessionId(login.access_token)}),true);
assert.equal(await rpc('isomo_bind_login_session',{p_ticket:checked.ticket,p_user:uid,p_session_id:sessionId(login.access_token)}),false);
const context=await rpc('isomo_identity_context',{},anon,login.access_token);assert(context.active&&context.passwordAuthenticated&&context.mfaRequired&&!context.mfaSatisfied);
const factor=await post('/auth/v1/factors',{factor_type:'totp',friendly_name:'CI fixture'},anon,login.access_token);
const challenge=await post(`/auth/v1/factors/${factor.id}/challenge`,{},anon,login.access_token);
const upgraded=await post(`/auth/v1/factors/${factor.id}/verify`,{challenge_id:challenge.id,code:totp(factor.totp.secret)},anon,login.access_token);
assert.equal(sessionId(upgraded.access_token),sessionId(login.access_token),'Provider changed session ID during MFA upgrade');
assert.equal((await rpc('isomo_identity_context',{},anon,upgraded.access_token)).mfaSatisfied,true);
const refreshed=await post('/auth/v1/token?grant_type=refresh_token',{refresh_token:upgraded.refresh_token});
assert.equal(await rpc('isomo_active_session',{},anon,refreshed.access_token),true);
const recovery=await generate('recovery');const proof=await verify(recovery,'recovery');await verify(recovery,'recovery',false);
assert.equal(await rpc('isomo_set_secure_password',{p_user:proof.user.id,p_password:updated}),true);
assert.equal(await rpc('isomo_active_session',{},anon,refreshed.access_token),false);
assert.equal((await rpc('isomo_verify_app_password',{p_email:email,p_password:password})).ok,false);
assert.equal((await rpc('isomo_verify_app_password',{p_email:email,p_password:updated})).ok,true);
console.log('Provider invite, recovery, session binding, TOTP and refresh integration passed.');
