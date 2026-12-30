import { useEffect, useLayoutEffect, useState } from 'react';
import { supabase } from './lib';

export type Theme = 'light' | 'mild' | 'dark';
const guestKey = 'isomo_theme_preference';
const accountField = 'isomo_theme';
const accountKey = (id: string) => `${guestKey}:pending:${id}`;

function asTheme(value: unknown): Theme | null {
  return value === 'light' || value === 'mild' || value === 'dark' ? value : null;
}

function read(key: string) {
  try { return asTheme(localStorage.getItem(key)); } catch { return null; }
}

function store(key: string, theme: Theme | null) {
  try {
    if (theme) localStorage.setItem(key, theme);
    else localStorage.removeItem(key);
  } catch { /* The current choice still applies when storage is unavailable. */ }
}

type Account = { id: string; theme: Theme | null };
type Pending = { id: string; theme: Theme };

export function useTheme() {
  const [guest, setGuest] = useState(() => read(guestKey));
  const [account, setAccount] = useState<Account | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [system, setSystem] = useState<Theme>(() => matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const scopedPending = pending?.id === account?.id ? pending : null;
  const theme = scopedPending?.theme ?? account?.theme ?? guest ?? system;

  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystem(media.matches ? 'dark' : 'light');
    media.addEventListener('change', update);
    update();
    const syncGuest = (event: StorageEvent) => {
      if (event.key === guestKey || event.key === null) setGuest(read(guestKey));
    };
    window.addEventListener('storage', syncGuest);
    const onOnline = () => retry(attempt => attempt + 1);
    window.addEventListener('online', onOnline);
    let currentId: string | undefined;
    let active = true;
    // Re-fetch the signed-in user's latest theme when a second device changes it.
    // This runs on foreground/resume rather than polling Auth continuously.
    const syncAccountTheme = async () => {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (!active || error || !user || currentId !== user.id) return;
        setAccount({ id: user.id, theme: asTheme(user.user_metadata?.[accountField]) });
      } catch {
        // Keep the last known theme if the device is offline.
      }
    };
    const onForeground = () => {
      if (document.visibilityState === 'visible') void syncAccountTheme();
    };
    window.addEventListener('focus', onForeground);
    window.addEventListener('pageshow', onForeground);
    document.addEventListener('visibilitychange', onForeground);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user;
      setAccount(user ? { id: user.id, theme: asTheme(user.user_metadata?.[accountField]) } : null);
      if (currentId !== user?.id) {
        currentId = user?.id;
        const stored = user ? read(accountKey(user.id)) : null;
        setPending(user && stored ? { id: user.id, theme: stored } : null);
        setSaveFailed(false);
      }
      // Run after the auth callback completes to avoid awaiting network work
      // inside Supabase's auth event handler.
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
        window.setTimeout(() => { if (active) void syncAccountTheme(); }, 0);
      }
    });
    return () => {
      active = false;
      media.removeEventListener('change', update);
      window.removeEventListener('storage', syncGuest);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onForeground);
      window.removeEventListener('pageshow', onForeground);
      document.removeEventListener('visibilitychange', onForeground);
      subscription.unsubscribe();
    };
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!scopedPending) return;
    const selection = scopedPending;
    let active = true;
    // Coalesce rapid changes and let the auth subscription finish before writing.
    const timer = window.setTimeout(async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!active || session?.user.id !== selection.id) return;
        const { error } = await supabase.auth.updateUser({ data: { [accountField]: selection.theme } });
        if (error) throw error;
        if (!active) return;
        store(accountKey(selection.id), null);
        setPending(current => current === selection ? null : current);
        setSaveFailed(false);
      } catch {
        if (active) setSaveFailed(true);
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [scopedPending, attempt]);

  function selectTheme(value: Theme) {
    if (account) {
      store(accountKey(account.id), value);
      setPending({ id: account.id, theme: value });
      setSaveFailed(false);
    } else {
      store(guestKey, value);
      setGuest(value);
    }
    window.dispatchEvent(new CustomEvent<Theme>('isomo:theme-change', { detail: value }));
  }

  // Keep the app-wide floating control and the entry-screen control in sync.
  useEffect(() => {
    const syncTheme = (event: Event) => {
      const value = (event as CustomEvent<Theme>).detail;
      if (value !== 'light' && value !== 'mild' && value !== 'dark') return;
      if (account) {
        store(accountKey(account.id), value);
        setPending({ id: account.id, theme: value });
        setSaveFailed(false);
      } else {
        store(guestKey, value);
        setGuest(value);
      }
    };
    window.addEventListener('isomo:theme-change', syncTheme);
    return () => window.removeEventListener('isomo:theme-change', syncTheme);
  }, [account]);

  return { theme, selectTheme, saveFailed };
}
