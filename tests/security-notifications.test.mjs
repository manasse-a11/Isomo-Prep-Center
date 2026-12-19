import assert from 'node:assert/strict';
import test from 'node:test';
import {deliverNotice} from '../server/identity.ts';
import notificationHandler from '../api/security-notifications.ts';

test('lockout notification is delivered using a stable idempotency key, and only successful delivery marks the event', async t=>{
 const before={key:process.env.RESEND_API_KEY,from:process.env.ISOMO_SECURITY_FROM};
 process.env.RESEND_API_KEY='fixture-mail-key';process.env.ISOMO_SECURITY_FROM='security@example.test';
 t.after(()=>{for(const [name,value] of [['RESEND_API_KEY',before.key],['ISOMO_SECURITY_FROM',before.from]]){if(value===undefined)delete process.env[name];else process.env[name]=value;}});
 const event={id:'fixture-event',user_id:'fixture-user'};let sent=false,marks=0;
 const db={auth:{admin:{getUserById:async id=>{assert.equal(id,event.user_id);return {data:{user:{email:'learner@example.test'}}};}}},from(table){assert.equal(table,'isomo_security_notifications');return {update(body){assert.match(body.delivered_at,/^\d{4}-/);return {eq:async (key,value)=>{assert.equal(key,'id');assert.equal(value,event.id);marks++;return {error:null};}};}};}};
 t.mock.method(globalThis,'fetch',async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');assert.equal(opts.headers['Idempotency-Key'],'isomo-lockout-fixture-event');const body=JSON.parse(opts.body);assert.deepEqual(body.to,['learner@example.test']);assert.match(body.text,/15-minute lock/);return new Response(null,{status:sent?200:503});});
 assert.equal(await deliverNotice(db,event),false);assert.equal(marks,0);
 sent=true;assert.equal(await deliverNotice(db,event),true);assert.equal(marks,1);
});

test('notification retry endpoint rejects an unauthenticated scheduler',async t=>{
 const previous=process.env.CRON_SECRET;process.env.CRON_SECRET='fixture-cron-secret';t.after(()=>{if(previous===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=previous;});
 const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;return this;}};
 await notificationHandler({method:'GET',headers:{authorization:'Bearer wrong'}},res);assert.equal(res.code,401);
});
