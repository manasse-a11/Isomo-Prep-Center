import assert from 'node:assert/strict';
import { test } from 'node:test';
import sessionHandler from '../api/session.ts';

const origin = 'https://isomo.example.test';
const access = 'header.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.signature';

function request(action, extra = {}) {
  const headers = { host: 'isomo.example.test', origin, ...extra.headers };
  return { method: 'POST', body: { action, ...extra.body }, headers };
}

function response() {
  return {
    headers: {},
    setHeader(key, value) { this.headers[key] = value; return this; },
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; return this; },
  };
}

test('the gateway keeps provider refresh tokens in secure cookies and validates the request origin', async t => {
  const previousService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-service';
  t.after(()=>{if(previousService===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=previousService;});
  const previous = process.env.VITE_SUPABASE_URL;
  const previousKey = process.env.VITE_SUPABASE_ANON_KEY;
  process.env.VITE_SUPABASE_URL = 'https://fixture.supabase.co';
  process.env.VITE_SUPABASE_ANON_KEY = 'fixture-key';
  t.after(() => {
    if (previous === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = previous;
    if (previousKey === undefined) delete process.env.VITE_SUPABASE_ANON_KEY;
    else process.env.VITE_SUPABASE_ANON_KEY = previousKey;
  });
  const refreshRequests = [];
  let active=true;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('/rpc/isomo_rate_limit_auth')) return Response.json(true);
    if (url.includes('/rpc/isomo_active_session')) return Response.json(active);
    if (url.endsWith('/user')) return Response.json({ id: 'sample' });
    refreshRequests.push(JSON.parse(options.body).refresh_token);
    return Response.json({ access_token: access, refresh_token: 'fixture-provider-secret', user: { id: 'sample' } });
  });
  const refused = response();
  await sessionHandler(request('clear', { headers: { origin: 'https://other.example.test' } }), refused);
  assert.equal(refused.code, 403);
  assert.equal(refreshRequests.length, 0);

  const adopted = response();
  await sessionHandler(request('adopt', { body: { refreshToken: 'initial-provider-token' } }), adopted);
  assert.equal(adopted.code, 200);
  assert.equal(adopted.headers['Cache-Control'], 'private, no-store');
  assert.equal(adopted.headers['Vercel-CDN-Cache-Control'], 'no-store');
  assert.equal(adopted.data.refresh_token, 'isomo-http-only-session');
  assert.doesNotMatch(JSON.stringify(adopted.data), /fixture-provider-secret/);
  assert.equal(adopted.headers['Set-Cookie'].length, 2);
  for (const value of adopted.headers['Set-Cookie']) assert.match(value, /Path=\/; HttpOnly; Secure; SameSite=Lax/);

  const headers = { cookie: adopted.headers['Set-Cookie'].map(value => value.split(';')[0]).join('; ') };
  const restored = response();
  await sessionHandler(request('restore', { headers }), restored);
  assert.equal(restored.code, 200);
  assert.equal(restored.data.user.id, 'sample');
  assert.deepEqual(refreshRequests, ['initial-provider-token']);

  const refreshed = response();
  await sessionHandler(request('refresh', { headers }), refreshed);
  assert.equal(refreshed.code, 200);
  assert.deepEqual(refreshRequests, ['initial-provider-token', 'fixture-provider-secret']);
  assert.equal(refreshed.data.refresh_token, 'isomo-http-only-session');

  active=false;
  const bypass=response();
  await sessionHandler(request('adopt',{body:{refreshToken:'native-unbound-token'}}),bypass);
  assert.equal(bypass.code,401);
  assert.equal(bypass.headers['Set-Cookie'],undefined);
  const revoked=response();await sessionHandler(request('restore',{headers}),revoked);assert.equal(revoked.code,401);
  assert(revoked.headers['Set-Cookie'].every(v=>v.endsWith('Max-Age=0')));
  const cleared = response();
  await sessionHandler(request('clear', { headers }), cleared);
  assert.equal(cleared.code, 200);
  assert(cleared.headers['Set-Cookie'].every(value => value.endsWith('Max-Age=0')));
});
