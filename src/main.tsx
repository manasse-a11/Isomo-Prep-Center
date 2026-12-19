import { StrictMode, Suspense, Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import PWAInstall from './PWAInstall';
import './index.css';
import { restoreCookieSession } from './lib';
import { LegalPage } from './LegalControls';
import { PasswordSetup } from './IdentitySecurity';

declare global {
  interface Window {
    __ISOMO_APP_STARTED__?: () => void;
  }
}

class AppCrashBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('ISOMO rendering error:', error, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return <CrashScreen message={this.state.error} />;
    }
    return this.props.children;
  }
}

function CrashScreen({ message }: { message: string }) {
  return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--app-bg)', color: 'var(--ink)', fontFamily: 'system-ui, sans-serif' }}>
    <section style={{ maxWidth: 520, background: 'var(--surface)', padding: 28, borderRadius: 18, boxShadow: '0 12px 45px var(--shadow)' }}>
      <h1 style={{ marginTop: 0 }}>ISOMO Prep Center encountered a problem</h1>
      <p>The app detected an error instead of showing a blank page. Please reload once. If it persists, send this diagnostic message to support.</p>
      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', padding: 12, background: 'var(--soft)', borderRadius: 8 }}>{message}</pre>
      <button onClick={() => location.reload()} style={{ padding: '12px 18px', border: 0, borderRadius: 9, background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 700 }}>Reload app</button>
    </section>
  </main>;
}

window.addEventListener('error', (event) => {
  console.error('ISOMO window error:', event.error || event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  console.error('ISOMO unhandled promise rejection:', event.reason);
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => registration.update())
      .catch((error) => console.error('ISOMO offline support could not be enabled:', error));
  });
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  document.body.innerHTML = '<main style="font:16px system-ui;padding:24px">ISOMO could not start: the page root is missing. Please reload.</main>';
} else {
  window.__ISOMO_APP_STARTED__?.();
  const start = async () => {
    const hash = new URLSearchParams(location.hash.slice(1));
    const action = hash.get('auth_action'), tokenHash = hash.get('token_hash');
    if ((action === 'invite' || action === 'recovery') && tokenHash) {
      // Remove the credential from the URL immediately. Keep it only in memory.
      history.replaceState(null,'',location.pathname);
      createRoot(rootElement).render(<PasswordSetup type={action} tokenHash={tokenHash}/>);
      return;
    }
    const legal = new URLSearchParams(location.search).get('legal');
    if (legal === 'terms' || legal === 'privacy') {
      createRoot(rootElement).render(<LegalPage type={legal}/>);
      return;
    }
    try { await restoreCookieSession(); } catch { /* The entry screen stays available after a session restore failure. */ }
    createRoot(rootElement).render(
      <StrictMode>
        <AppCrashBoundary>
          <>
            <Suspense fallback={<main className="app-loading" role="status">Loading ISOMO learning workspace.</main>}><App /></Suspense>
            <PWAInstall />
          </>
        </AppCrashBoundary>
      </StrictMode>
    );
  };
  void start().catch(error => {
    console.error('ISOMO startup failure:', error);
    rootElement.innerHTML = '<main style="font:16px system-ui;padding:24px">ISOMO could not start. Reload the app and try again.</main>';
  });
}
