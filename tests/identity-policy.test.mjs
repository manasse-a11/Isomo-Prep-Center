import test from 'node:test';
import assert from 'node:assert/strict';
import { identityPrincipal, canUsePrivateRoute } from '../supabase/functions/isomo-api/identityPolicy.mjs';

const context=(roles,overrides={})=>({active:true,verified:true,passwordReady:true,passwordAuthenticated:true,status:'approved',mfaRequired:false,mfaSatisfied:false,roles,...overrides});

test('FR-AUTH: no private route for anonymous, revoked, unverified, weak-password or suspended principals',()=>{
  for(const state of [{active:false},{verified:false},{passwordReady:false},{passwordAuthenticated:false},{status:'suspended'},{status:'pending'}]){
    const p=identityPrincipal(context(['student'],state));
    assert.equal(p.has('student'),false);
    assert.equal(canUsePrivateRoute(p,'GET','/api/progress'),false);
  }
  assert.equal(canUsePrivateRoute(identityPrincipal(null),'GET','/api/progress'),false);
});
test('NFR-SEC: admin must be AAL2 even if provider context omits MFA requirement',()=>{
  assert.equal(identityPrincipal(context(['admin'])).has('admin'),false);
  assert.equal(identityPrincipal(context(['admin'],{mfaSatisfied:true})).has('admin'),true);
  assert.equal(identityPrincipal(context(['course_lead'],{mfaRequired:true})).has('course_lead'),false);
});
test('FR-AUTH: exact trusted roles support multiple grants, never public or metadata elevation',()=>{
  const p=identityPrincipal(context(['student','reviewer','reviewer','public','superadmin'],{user_metadata:{role:'admin'}}));
  assert.deepEqual(p.roles,['student','reviewer']);
  assert.equal(p.has('admin'),false); assert.equal(p.has('student'),true);assert.equal(p.has('reviewer'),true);
});
test('reviewer-only accounts can review scoped submissions but not learn or administer',()=>{
  const p=identityPrincipal(context(['reviewer']));
  assert.equal(canUsePrivateRoute(p,'GET','/api/study-submissions'),true);
  assert.equal(canUsePrivateRoute(p,'POST','/api/study-submissions/review'),true);
  assert.equal(canUsePrivateRoute(p,'POST','/api/study-submissions'),false);
  assert.equal(canUsePrivateRoute(p,'GET','/api/teacher/overview'),false);
  assert.equal(canUsePrivateRoute(p,'POST','/api/admin/invite'),false);
});
test('funder and public do not gain private learner permissions',()=>{
  for(const roles of [[],['funder'],['public']]) assert.equal(canUsePrivateRoute(identityPrincipal(context(roles)),'GET','/api/progress'),false);
});
