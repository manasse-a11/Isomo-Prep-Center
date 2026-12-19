import assert from 'node:assert/strict';
import test from 'node:test';
import { verifiedEmail } from '../supabase/functions/isomo-api/accessPolicy.mjs';
import { identityPrincipal } from '../supabase/functions/isomo-api/identityPolicy.mjs';
const ctx=(roles)=>({active:true,verified:true,passwordReady:true,passwordAuthenticated:true,status:'approved',roles});
test('email confirmation must come from the provider, never user metadata',()=>{
  assert.equal(verifiedEmail({email:'student@isomo.rw',user_metadata:{email_verified:true}}),null);
  assert.equal(verifiedEmail({email:'student@isomo.rw',email_confirmed_at:'confirmed',is_anonymous:true}),null);
  assert.equal(verifiedEmail({email:'invalid',email_confirmed_at:'confirmed'}),null);
});
test('verified email is normalized but does not convey any automatic access grant',()=>{
  for(const email of [' Student@ISOMO.RW ','student@example.test']){
    assert.equal(verifiedEmail({email,email_confirmed_at:'confirmed'}),email.trim().toLowerCase());
    assert.equal(identityPrincipal({...ctx([]),email}).learnerWorkspace,false);
  }
});
test('verified organization domains and role hints cannot grant admin privileges',()=>{
  const p=identityPrincipal({...ctx(['student']),email:'admin@isomo.rw',requested_role:'admin',user_metadata:{role:'admin'}});
  assert.equal(p.has('admin'),false);
});
test('an approved status without a role is not an access grant',()=>assert.equal(identityPrincipal(ctx([])).learnerWorkspace,false));
