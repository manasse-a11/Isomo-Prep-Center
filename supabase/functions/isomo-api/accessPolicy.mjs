export function verifiedEmail(user) {
  if (!user?.email_confirmed_at || user.is_anonymous || typeof user.email !== 'string') return null;
  const email = user.email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
