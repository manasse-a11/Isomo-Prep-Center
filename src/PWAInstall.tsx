import { useEffect, useState } from 'react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export default function PWAInstall() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<'ios' | 'mac' | 'windows' | 'other'>('other');
  const [browser, setBrowser] = useState<'safari' | 'supported' | 'other'>('other');

  useEffect(() => {
    const ua = window.navigator.userAgent;
    const isIOS = /iphone|ipad|ipod/i.test(ua);
    const isMac = /macintosh|mac os x/i.test(ua);
    const isWindows = /windows/i.test(ua);
    const isSafari = /safari/i.test(ua) && !/chrome|chromium|crios|edg/i.test(ua);
    setPlatform(isIOS ? 'ios' : isMac ? 'mac' : isWindows ? 'windows' : 'other');
    setBrowser(isSafari ? 'safari' : /chrome|chromium|edg/i.test(ua) ? 'supported' : 'other');

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(isStandalone);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setHelpOpen(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) return null;

  const install = async () => {
    // Chromium exposes this event when the site is installable. Calling prompt()
    // directly from the click handler opens the native OS/browser install flow.
    if (installPrompt) {
      const promptEvent = installPrompt;
      setInstallPrompt(null);
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      return;
    }
    // Safari does not expose beforeinstallprompt; its Add to Dock flow must be
    // initiated from Safari's own menu and cannot be launched by a website.
    setHelpOpen(true);
  };

  const instructions = platform === 'ios'
    ? <>
        <p>On your iPhone or iPad:</p>
        <ol style={{ paddingLeft: 22, lineHeight: 1.7 }}>
          <li>Open this page in Safari.</li>
          <li>Tap the Share button.</li>
          <li>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
        </ol>
      </>
    : platform === 'mac' && browser === 'safari'
      ? <>
          <p>Safari on macOS does not allow websites to open the install dialog automatically.</p>
          <ol style={{ paddingLeft: 22, lineHeight: 1.7 }}>
            <li>In Safari, open the <strong>File</strong> menu.</li>
            <li>Select <strong>Add to Dock</strong>.</li>
            <li>Confirm to add ISOMO Prep Center to your Dock.</li>
          </ol>
          <p>For one-click installation, open ISOMO in Chrome or Microsoft Edge and click Install app.</p>
        </>
      : <>
          <p>ISOMO's automatic install prompt is not available in this browser session.</p>
          <ol style={{ paddingLeft: 22, lineHeight: 1.7 }}>
            <li>Open ISOMO Prep Center in the latest <strong>Google Chrome</strong> or <strong>Microsoft Edge</strong>.</li>
            <li>Click <strong>Install app</strong> again and confirm the browser prompt.</li>
          </ol>
          <p>On Windows and macOS, Chrome and Edge can install ISOMO as a desktop app. If the prompt still does not appear, the browser may not currently consider the site installable.</p>
        </>;

  return (
    <>
      <button
        type="button"
        onClick={install}
        aria-label="Install ISOMO Prep Center"
        style={{
          position: 'fixed', right: 18, bottom: 18, zIndex: 1000,
          border: 0, borderRadius: 999, padding: '12px 17px',
          background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 700,
          fontSize: 14, boxShadow: '0 5px 22px var(--shadow)',
          cursor: 'pointer'
        }}
      >
        ↓ Install app
      </button>

      {helpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="isomo-install-title"
          onClick={() => setHelpOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1001, background: 'var(--scrim)',
            display: 'grid', placeItems: 'center', padding: 20
          }}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            style={{
              width: 'min(100%, 420px)', background: 'var(--surface)', color: 'var(--ink)',
              borderRadius: 20, padding: 24, boxShadow: '0 18px 60px var(--shadow)'
            }}
          >
            <h2 id="isomo-install-title" style={{ margin: '0 0 10px', fontSize: 21 }}>
              Install ISOMO Prep Center
            </h2>
            {instructions}
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              style={{
                marginTop: 8, border: 0, borderRadius: 10, padding: '11px 16px',
                background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 700, cursor: 'pointer'
              }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
