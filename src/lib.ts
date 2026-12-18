import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const functionUrl = import.meta.env.VITE_SUPABASE_FUNCTION_URL;

if (!supabaseUrl || !supabaseKey || !functionUrl) {
  throw new Error('ISOMO is missing its Supabase configuration. Please contact the administrator.');
}

export const useEmailOtp = import.meta.env.VITE_ISOMO_EMAIL_OTP === 'true';
const refreshMarker = 'isomo-http-only-session';

function cookieSessionRequest(action: 'restore' | 'refresh' | 'clear' | 'adopt', refreshToken?: string) {
  return fetch('/api/session', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({ action, ...(refreshToken ? { refreshToken } : {}) }),
  });
}

const sessionFetch: typeof fetch = (input, init) => {
  if (typeof input === 'string'
    && input.startsWith(supabaseUrl.replace(/\/$/, '') + '/auth/v1/token?')
    && input.endsWith('grant_type=refresh_token')
    && typeof init?.body === 'string'
    && JSON.parse(init.body).refresh_token === refreshMarker) {
    return cookieSessionRequest('refresh');
  }
  return fetch(input, init);
};

export const supabase = createClient(supabaseUrl, supabaseKey, useEmailOtp ? {
  auth: { persistSession: false },
  global: { fetch: sessionFetch },
} : undefined);

async function setCookieSession(response: Response) {
  if (!response.ok) throw new Error('Your secure session could not be started. Please sign in again.');
  const session = await response.json();
  const { error } = await supabase.auth.setSession({
    access_token: session.access_token,
    refresh_token: refreshMarker,
  });
  if (error) throw error;
}

export async function restoreCookieSession() {
  if (!useEmailOtp) return;
  // Google OAuth is processed by Supabase before the app subscribes to auth events.
  const { data: { session } } = await supabase.auth.getSession();
  if (session && session.refresh_token !== refreshMarker) {
    try {
      await setCookieSession(await cookieSessionRequest('adopt', session.refresh_token));
    } catch {
      await supabase.auth.signOut({ scope: 'local' });
    }
    return;
  }
  const response = await cookieSessionRequest('restore');
  if (response.ok) await setCookieSession(response);
}

export async function verifyEmailCode(email: string, token: string) {
  const verification = createClient(supabaseUrl, supabaseKey, {
    auth: { storageKey: 'isomo-otp-verification', detectSessionInUrl: false, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await verification.auth.verifyOtp({ email, token, type: 'email' });
  if (error) return error;
  if (!data.session) throw new Error('The verification session was unavailable.');
  await setCookieSession(await cookieSessionRequest('adopt', data.session.refresh_token));
  return null;
}

async function request(method: 'GET' | 'POST', path: string, body?: unknown, signal?: AbortSignal) {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session?.access_token) throw new Error('Please sign in to continue.');

  const response = await fetch(functionUrl + path, {
    method,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + session.access_token,
      apikey: supabaseKey,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return { data };
}

export const api = {
  get: (path: string, signal?: AbortSignal) => request('GET', path, undefined, signal),
  post: (path: string, body?: unknown, signal?: AbortSignal) => request('POST', path, body, signal),
};

export const auth = {
  async getUser() {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    const u = data.user;
    return u ? {
      userId: u.id,
      email: u.email,
      name: u.user_metadata?.full_name || u.user_metadata?.name || u.email,
      picture: u.user_metadata?.avatar_url,
      scope: 'email profile',
    } : null;
  },
  async signInWithGoogle(requestedRole = 'student') {
    window.localStorage.setItem('isomo_requested_role', requestedRole);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin, queryParams: { access_type: 'offline', prompt: 'select_account' } },
    });
    if (error) throw error;
  },
  async signOut() {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } finally {
      if (useEmailOtp) await cookieSessionRequest('clear');
    }
  },
};
