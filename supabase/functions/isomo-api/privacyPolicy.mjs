/** Accept only explicit declarations of both currently published versions. */
export function matchesLegalAcceptance(body, versions) {
  return body?.terms_accepted === true && body?.privacy_acknowledged === true
    && typeof versions?.terms_version === 'string' && typeof versions?.privacy_version === 'string'
    && body.terms_version === versions.terms_version && body.privacy_version === versions.privacy_version;
}

/** The identity is always taken from the verified bearer token; never from the request body. */
export function validDeletionConfirmation(body) {
  return body?.confirmation === 'DELETE' && typeof body?.code === 'string' && /^\d{6}$/.test(body.code)
    && !Object.hasOwn(body, 'userId') && !Object.hasOwn(body, 'user_id') && !Object.hasOwn(body, 'email');
}

export function sameVerifiedAccount(originalId, verifiedId) {
  return typeof originalId === 'string' && originalId.length > 0 && originalId === verifiedId;
}

export function authorizedCohort(grants, cohort, isAdmin = false) {
  return isAdmin === true || (typeof cohort === 'string' && Array.isArray(grants) && grants.includes(cohort));
}
