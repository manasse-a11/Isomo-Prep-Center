const domains = new Set(['circles.rw', 'isomo.rw', 'bridge2rwanda.org']);

export function verifiedEmail(user) {
  if (!user?.email_confirmed_at || user.is_anonymous || typeof user.email !== 'string') return null;
  const email = user.email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function initialAccess({ email, requestRole, admin, autoApproval }) {
  if (admin) return { requested_role: 'admin', status: 'approved' };
  const requested_role = requestRole === 'teacher' ? 'teacher' : 'student';
  const eligible = email && domains.has(email.slice(email.lastIndexOf('@') + 1));
  const status = autoApproval && requested_role === 'student' && eligible ? 'approved' : 'pending';
  return { requested_role, status };
}

export function effectiveAccess(row, email, configuredAdmin) {
  if (row.status !== 'approved') return { ...row, status: row.status };
  if (row.requested_role === 'admin' && !configuredAdmin && !row.reviewed_by) return { ...row, status: 'pending' };
  if (row.requested_role === 'student' && !row.reviewed_by && row.email !== email) return { ...row, status: 'pending' };
  return row;
}
