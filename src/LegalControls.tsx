import { useRef, useState, type FormEvent } from 'react';
import terms from '../docs/TERMS_OF_SERVICE.md?raw';
import privacy from '../docs/PRIVACY_POLICY.md?raw';
import { api, auth, supabase } from './lib';

export const LEGAL_VERSION = '2026-12-19.1';
export type Acceptance = { terms: boolean; privacy: boolean };
export const emptyAcceptance = (): Acceptance => ({ terms: false, privacy: false });
export const accepted = (value: Acceptance) => value.terms && value.privacy;
export function acceptancePayload(value: Acceptance) {
  return { terms_accepted: value.terms, privacy_acknowledged: value.privacy, terms_version: LEGAL_VERSION, privacy_version: LEGAL_VERSION };
}

export function LegalLinks() {
  return <div className="legal-links"><a href="?legal=privacy" target="_blank" rel="noopener">Privacy</a><a href="?legal=terms" target="_blank" rel="noopener">Terms</a></div>;
}

export function LegalAcceptance({ value, onChange, disabled = false }: { value: Acceptance; onChange: (value: Acceptance) => void; disabled?: boolean }) {
  return <fieldset className="legal-acceptance" disabled={disabled}>
    <legend>Required documents</legend>
    <label><input type="checkbox" required checked={value.terms} onChange={e => onChange({ ...value, terms: e.target.checked })}/><span>I have read and agree to the <a href="?legal=terms" target="_blank" rel="noopener">Terms of Service</a>.</span></label>
    <label><input type="checkbox" required checked={value.privacy} onChange={e => onChange({ ...value, privacy: e.target.checked })}/><span>I have read and acknowledge the <a href="?legal=privacy" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>
  </fieldset>;
}

export function LegalPage({ type }: { type: 'terms' | 'privacy' }) {
  const source = type === 'terms' ? terms : privacy;
  return <main className="legal-page"><a className="btn ghost" href="?">Back to ISOMO</a><article>{source.split(/\r?\n/).filter(Boolean).map((line, i) => line.startsWith('# ') ? <h1 key={i}>{line.slice(2)}</h1> : line.startsWith('## ') ? <h2 key={i}>{line.slice(3)}</h2> : <p key={i}>{line}</p>)}</article><LegalLinks/></main>;
}

export function RenewAcceptance() {
  const [value, setValue] = useState(emptyAcceptance);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!accepted(value) || lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await api.post('/api/legal/accept', acceptancePayload(value)); window.location.reload(); }
    catch (e: any) { setError(e.message || 'Acceptance could not be recorded.'); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div className="entry-screen"><section className="entry-card"><h1>Review the ISOMO policies</h1><p>Confirm both documents before accessing your private workspace.</p><form className="auth-form" onSubmit={submit}><LegalAcceptance value={value} onChange={setValue} disabled={busy}/><button className="btn primary full" aria-busy={busy} disabled={busy || !accepted(value)}>Accept and continue</button></form>{error && <p role="alert">{error}</p>}<button className="btn ghost full" onClick={() => void auth.signOut()}>Sign out</button><DeleteAccount/></section></div>;
}

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [deleted, setDeleted] = useState(false);
  const lock = useRef(false);
  async function send() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage('');
    try { await api.post('/api/account/deletion-code', {}); setSent(true); setCode(''); setMessage('Check your email for the code. It expires after 10 minutes.'); }
    catch (e: any) { setMessage(e.message || 'Could not send a verification code.'); }
    finally { lock.current = false; setBusy(false); }
  }
  async function remove(event: FormEvent) {
    event.preventDefault();
    if (lock.current || !sent || !/^\d{6}$/.test(code) || confirmation !== 'DELETE') return;
    lock.current = true; setBusy(true); setMessage('');
    try {
      await api.post('/api/account/delete', { code, confirmation });
      setDeleted(true); setMessage('Your account has been deleted.');
      // The sign-out event may unmount settings; show confirmation on the entry screen.
      try { sessionStorage.setItem('isomo_deleted_confirmation', '1'); } catch { /* Account was already deleted. */ }
      try { await auth.signOut(); } catch { try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* Auth account is gone; server denies stale tokens. */ } }
      window.location.reload();
    } catch (e: any) { setMessage(e.message || 'Deletion could not be completed. Contact support before trying again.'); setSent(false); }
    finally { lock.current = false; setBusy(false); }
  }
  if (!open) return <button type="button" className="btn outline danger-outline" onClick={() => setOpen(true)}>Delete account</button>;
  return <section className="account-deletion" aria-label="Delete account"><h3>Delete your account</h3><p>Deletion removes your account, profile, learning history, recordings, stored files, and your owned projects or classes. Other participants may lose access to those shared spaces. Restricted backups or records required by law may remain under the approved retention schedule. This cannot be undone.</p><p>We will send a fresh code to the verified email on your account. Administrator accounts require a managed handover.</p>
    {!sent && !deleted && <button type="button" className="btn primary" aria-busy={busy} disabled={busy} onClick={send}>Send verification code</button>}
    {sent && !deleted && <form onSubmit={remove} className="email-verification-fields"><label htmlFor="delete-code">Verification code</label><input id="delete-code" className="teacher-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))}/><label htmlFor="delete-confirm">Type DELETE to permanently confirm</label><input id="delete-confirm" className="teacher-input" value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="off"/><button className="btn danger" type="submit" aria-busy={busy} disabled={busy || code.length !== 6 || confirmation !== 'DELETE'}>Delete account</button><button type="button" className="btn ghost" disabled={busy} onClick={send}>Resend code</button></form>}
    {message && <p role="status" className="note-box">{message}</p>}{!deleted && <button type="button" className="btn ghost" disabled={busy} onClick={() => { setOpen(false); setSent(false); setCode(''); setConfirmation(''); setMessage(''); }}>Cancel</button>}
  </section>;
}
