import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/auth-password.ts';

function response(){return {headers:{},setHeader(k,v){this.headers[k]=v;return this;},status(code){this.code=code;return this;},json(data){this.data=data;return this;}};}
const request=(body,origin='https://isomo.example.test')=>({method:'POST',headers:{host:'isomo.example.test',origin},body});
const body={type:'recovery',tokenHash:'a'.repeat(64),password:'Secure fixture password 123'};

test('password completion rejects cross-origin, malformed token and short or truncated passwords',async()=>{
  for(const [r,status] of [[request(body,'https://evil.example.test'),403],[request({...body,tokenHash:'bad'}),400],[request({...body,password:'short'}),400],[request({...body,password:'x'.repeat(73)}),400]]){
    const res=response();await handler(r,res);assert.equal(res.code,status);assert.equal(res.headers['Cache-Control'],'private, no-store');
  }
});

test('password completion consumes provider proof, binds the server-confirmed identity and refuses token reuse',async t=>{
  const env={SUPABASE_URL:'https://provider.example.test',SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-service'};
  const before={};for(const k of Object.keys(env)){before[k]=process.env[k];process.env[k]=env[k];}
  t.after(()=>{for(const k of Object.keys(env)){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];}});
  let attempts=0, writes=0;
  const uid='55555555-5555-4555-8555-555555555555';
  t.mock.method(globalThis,'fetch',async(input,options)=>{
    const url=String(input);
    if(url.includes('/rpc/isomo_rate_limit_auth'))return Response.json(true);
    if(url.includes('/auth/v1/verify')){
      attempts++;
      if(attempts>1)return Response.json({message:'expired'},{status:400});
      return Response.json({user:{id:uid,email:'fixture@example.test',email_confirmed_at:'2026-12-19T00:00:00Z'},access_token:'fixture-token',refresh_token:'fixture-refresh',expires_in:600,token_type:'bearer'});
    }
    if(url.includes('/rest/v1/rpc/isomo_set_secure_password')){
      writes++;assert.deepEqual(JSON.parse(options.body),{p_user:uid,p_password:body.password});return Response.json(true);
    }
    throw new Error('Unexpected request');
  });
  const first=response();await handler(request({...body,userId:'attacker-supplied'}),first);
  assert.equal(first.code,200);assert.deepEqual(first.data,{saved:true});assert.equal(writes,1);
  const replay=response();await handler(request(body),replay);assert.equal(replay.code,400);assert.equal(writes,1);
});
