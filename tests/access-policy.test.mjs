import assert from 'node:assert/strict';
import test from 'node:test';
import { effectiveAccess, initialAccess, verifiedEmail } from '../supabase/functions/isomo-api/accessPolicy.mjs';

const confirmed = email => verifiedEmail({ email, email_confirmed_at: '2026-12-18T20:00:00Z' });
const register = (email, requestRole = 'student', autoApproval = true) =>
  initialAccess({ email: confirmed(email), requestRole, admin: false, autoApproval });

test('only verified exact organizational email domains qualify automatically', () => {
  for (const address of ['student@isomo.rw', 'Student@CIRCLES.RW', 'scholar@bridge2rwanda.org']) {
    assert.deepEqual(register(address), { requested_role: 'student', status: 'approved' });
  }
  for (const address of ['person@notisomo.rw', 'person@isomo.rw.example.com', 'person@learn.bridge2rwanda.org', 'person@example.com']) {
    assert.equal(register(address).status, 'pending');
  }
  assert.equal(verifiedEmail({ email: 'student@isomo.rw', user_metadata: { email_verified: true } }), null);
  assert.equal(verifiedEmail({ email: 'student@isomo.rw', email_confirmed_at: 'confirmed', is_anonymous: true }), null);
  assert.equal(initialAccess({ email: null, requestRole: 'student', admin: false, autoApproval: true }).status, 'pending');
});

test('teacher and administrator access cannot be acquired by requesting a role', () => {
  assert.deepEqual(register('teacher@circles.rw', 'teacher'), { requested_role: 'teacher', status: 'pending' });
  assert.deepEqual(register('person@example.com', 'admin'), { requested_role: 'student', status: 'pending' });
  assert.equal(register('student@isomo.rw', 'student', false).status, 'pending');
});

test('existing rejection and suspension take precedence over a verified domain', () => {
  for (const status of ['rejected', 'archived', 'suspended']) {
    const row = { status, requested_role: 'student', email: 'student@isomo.rw' };
    assert.equal(effectiveAccess(row, row.email, false).status, status);
  }
  const reviewed = { status: 'approved', requested_role: 'teacher', email: 'teacher@example.com', reviewed_by: 'administrator' };
  assert.deepEqual(effectiveAccess(reviewed, reviewed.email, false), reviewed);
});

test('a new email cannot inherit an automatic approval', () => {
  const row = { status: 'approved', requested_role: 'student', email: 'student@isomo.rw', reviewed_by: null };
  assert.equal(effectiveAccess(row, row.email, false).status, 'approved');
  assert.equal(effectiveAccess(row, 'student@example.com', false).status, 'pending');
});
