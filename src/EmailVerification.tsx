import { useEffect, useState, type FormEvent } from 'react';
import { supabase, verifyEmailCode } from './lib';

const expiryMs = 600_000;
const cooldownMs = 60_000;
const resendKey = 'isomo_email_resend_at';

function savedCooldown() {
  try { return Number(sessionStorage.getItem(resendKey)) || 0; } catch { return 0; }
}

type Props = { role: 'student' | 'teacher'; cohort: string };

export default function EmailVerification({ role, cohort }: Props) {
  const [email, setEmail] = useState('');
  const [destination, setDestination] = useState('');
  const [code, setCode] = useState('');
  const [sentAt, setSentAt] = useState(0);
  const [clock, setClock] = useState(Date.now);
  const [nextSend, setNextSend] = useState(savedCooldown);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [verified, setVerified] = useState(false);
  const remaining = Math.max(0, Math.ceil((nextSend - clock) / 1000));
  const expired = Boolean(sentAt && clock - sentAt >= expiryMs);

  useEffect(() => {
    if (!sentAt && !nextSend) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sentAt, nextSend]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || nextSend > Date.now()) return;
    const address = (destination || email).trim().toLowerCase();
    if (!address || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setFeedback('Enter a valid email address.');
      return;
    }
    setBusy(true);
    setFeedback('');
    const requestTime = Date.now();
    const retryAt = requestTime + cooldownMs;
    setClock(requestTime);
    setNextSend(retryAt);
    try { sessionStorage.setItem(resendKey, String(retryAt)); } catch { /* Auth applies its own rate limits. */ }
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: address,
        options: {
          shouldCreateUser: true,
          data: { requested_role: role, requested_cohort: role === 'student' ? cohort || null : null },
        },
      });
      if (error && (error.status === 429 || error.status === 0 || (error.status || 0) >= 500)) {
        setFeedback(error.status === 429 ? 'Please wait before requesting another code.' : 'Email verification is temporarily unavailable. Please try again shortly.');
        return;
      }
      setDestination(address);
      setCode('');
      setSentAt(requestTime);
      setFeedback('Check your inbox for a verification code. The code expires in 10 minutes.');
    } catch {
      setFeedback('Email verification is temporarily unavailable. Please try again shortly.');
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (busy || !/^\d{6}$/.test(code)) return;
    if (Date.now() - sentAt >= expiryMs) {
      setFeedback('This code has expired. Request a new code.');
      return;
    }
    setFeedback('');
    setBusy(true);
    try {
      const error = await verifyEmailCode(destination, code);
      if (error) {
        setFeedback(error.status === 429
          ? 'Too many verification attempts. Please wait and try again.'
          : error.status === 0 || (error.status || 0) >= 500
            ? 'Verification is temporarily unavailable. Please try again shortly.'
            : 'This code is invalid, expired or already used. Check the email or request a new code.');
        return;
      }
      setCode('');
      setVerified(true);
      setFeedback('Email verified. Checking your ISOMO access…');
    } catch {
      setFeedback('Verification is temporarily unavailable. Please try again shortly.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="auth-form" aria-label="Email verification">
    {destination ? <>
      <p className="email-verification-note">Enter the six-digit code sent to <strong>{destination}</strong>.</p>
      <form className="email-verification-fields" onSubmit={verify}>
        <label className="profile-field-label" htmlFor="auth-otp">Verification code</label>
        <input id="auth-otp" className="teacher-input" type="text" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" maxLength={6} required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))}/>
        <button className="btn primary full" type="submit" disabled={busy || expired || verified || code.length !== 6}>Verify email</button>
      </form>
      <div className="email-verification-actions">
        <button className="btn outline" type="button" disabled={busy || verified || remaining > 0} onClick={send}>{remaining ? `Resend in ${remaining}s` : 'Resend code'}</button>
        <button className="btn outline" type="button" disabled={busy || verified} onClick={() => { setDestination(''); setCode(''); setSentAt(0); setFeedback(''); }}>Change email</button>
      </div>
      {expired && !verified && <p className="email-verification-note">This code has expired. Request a new code.</p>}
    </> : <form className="email-verification-fields" onSubmit={send}>
      <label className="profile-field-label" htmlFor="auth-email">Email address</label>
      <input id="auth-email" className="teacher-input" type="email" autoComplete="email" maxLength={254} required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com"/>
      <button className="btn primary full" type="submit" disabled={busy || remaining > 0}>{busy ? 'Sending…' : remaining ? `Send again in ${remaining}s` : 'Send verification code'}</button>
    </form>}
    {feedback && <div className="note-box" role="status">{feedback}</div>}
  </section>;
}
