/** Legacy entry component retained for compatibility: no passwordless sign-in or signup. */
export default function EmailVerification() {
  return <div className="entry-screen"><div className="entry-card"><h1>Invitation required</h1><p>Use your invitation email to verify your address and set your password. If you already have an account, sign in or request password recovery.</p><a href="/" className="btn primary full">Return to sign-in</a></div></div>;
}
