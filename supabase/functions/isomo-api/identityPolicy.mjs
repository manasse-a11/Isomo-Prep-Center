export const identityRoles = Object.freeze(['student','reviewer','course_lead','admin','funder']);

export function identityPrincipal(context) {
  const roles = Array.isArray(context?.roles) ? [...new Set(context.roles.filter(role=>identityRoles.includes(role)))] : [];
  const active = context?.active === true;
  const approved = context?.status === 'approved';
  const ready = active && context?.verified === true && context?.passwordReady === true && context?.passwordAuthenticated === true &&
    (!(context?.mfaRequired === true || roles.includes('admin')) || context?.mfaSatisfied === true);
  const has = role => approved && ready && roles.includes(role);
  const legacyRole = roles.includes('admin')?'admin':roles.includes('course_lead')?'teacher':roles.includes('student')?'student':roles.includes('reviewer')?'reviewer':roles.includes('funder')?'funder':null;
  return {roles,ready,has,legacyRole,learnerWorkspace:has('student')||has('course_lead')||has('admin')};
}

export function canUsePrivateRoute(principal, method, route) {
  if (principal.learnerWorkspace) return true;
  return principal.has('reviewer') && ((method==='GET'&&route==='/api/study-submissions') || (method==='POST'&&route==='/api/study-submissions/review'));
}
