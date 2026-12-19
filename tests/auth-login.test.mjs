import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../api/auth-login.ts';
const uid='55555555-5555-4555-8555-555555555555',sid='55555555-5555-4555-8555-555555555551';
const user={id:uid,email:'fixture@example.test',email_confirmed_at:'2026-12-19T00:00:00Z'};
const token='header.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+600,session_id:sid})).toString('base64url')+'.sig';
const req=(origin='https://site.example.test')=>({method:'POST',headers:{host:'site.example.test',origin},body:{email:user.email,password:'Fixture password 123'}});
const res=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(data){this.data=data;return this;}});
test('Free-plan gateway rates, verifies, generates provider proof, and binds before issuing cookies',async t=>{
 const env={SUPABASE_URL:'https://provider.example.test',SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-service'};
 const before={};for(const k of Object.keys(env)){before[k]=process.env[k];process.env[k]=env[k];}
 t.after(()=>{for(const k of Object.keys(env)){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];}});
 let allowed=true,valid=true,bound=true;const calls=[];
 t.mock.method(globalThis,'fetch',async(input,opts)=>{
  const url=String(input);const body=JSON.parse(opts.body||'{}');
  if(url.includes('isomo_rate_limit_auth')){calls.push('rate');assert.equal(body.p_purpose,'login');return Response.json(allowed);}
  if(url.includes('isomo_verify_app_password')){calls.push('password');assert.equal(body.p_email,user.email);return Response.json(valid?{ok:true,userId:uid,ticket:'fixture-ticket'}:{ok:false});}
  if(url.includes('/admin/generate_link')){calls.push('generate');return Response.json({...user,action_link:'https://provider.example.test',email_otp:'000000',hashed_token:'fixture-otp',verification_type:'magiclink',redirect_to:''});}
  if(url.includes('/auth/v1/verify')){calls.push('otp');assert.equal(body.token_hash,'fixture-otp');return Response.json({user,access_token:token,refresh_token:'provider-secret',expires_in:600,token_type:'bearer'});}
  if(url.includes('isomo_bind_login_session')){calls.push('bind');assert.deepEqual(body,{p_ticket:'fixture-ticket',p_user:uid,p_session_id:sid});return Response.json(bound);}
  throw new Error('Unexpected fetch');
 });
 const cross=res();await handler(req('https://other.example.test'),cross);assert.equal(cross.code,403);assert.deepEqual(calls,[]);
 allowed=false;const limited=res();await handler(req(),limited);assert.equal(limited.code,429);assert.deepEqual(calls.splice(0),['rate']);
 allowed=true;valid=false;const denied=res();await handler(req(),denied);assert.equal(denied.code,401);assert.deepEqual(calls.splice(0),['rate','password']);assert.equal(denied.headers['Set-Cookie'],undefined);
 valid=true;bound=false;const unbound=res();await handler(req(),unbound);assert.equal(unbound.code,503);assert.deepEqual(calls.splice(0),['rate','password','generate','otp','bind']);assert.equal(unbound.headers['Set-Cookie'],undefined);
 bound=true;const success=res();await handler(req(),success);assert.equal(success.code,200);assert.deepEqual(calls,['rate','password','generate','otp','bind']);assert.equal(success.data.refresh_token,'isomo-http-only-session');assert.doesNotMatch(JSON.stringify(success.data),/provider-secret/);assert(success.headers['Set-Cookie'].every(x=>x.includes('HttpOnly; Secure; SameSite=Lax')));
});
