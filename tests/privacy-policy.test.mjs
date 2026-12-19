import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { matchesLegalAcceptance, validDeletionConfirmation, sameVerifiedAccount, authorizedCohort } from '../supabase/functions/isomo-api/privacyPolicy.mjs';

const versions={terms_version:'2026-12-19.1',privacy_version:'2026-12-19.1'};
const valid={...versions,terms_accepted:true,privacy_acknowledged:true};
test('acceptance requires both literal affirmative declarations and the exact current versions',()=>{
  assert.equal(matchesLegalAcceptance(valid,versions),true);
  for(const invalid of [null,{}, {...valid,terms_accepted:false},{...valid,privacy_acknowledged:false},{...valid,terms_accepted:'true'},{...valid,terms_version:'old'},{...valid,privacy_version:'old'}]) assert.equal(matchesLegalAcceptance(invalid,versions),false);
});
test('deletion requires explicit confirmation, six digits and no client-supplied target identity',()=>{
  assert.equal(validDeletionConfirmation({confirmation:'DELETE',code:'012345'}),true);
  for(const body of [null,{}, {confirmation:'delete',code:'012345'},{confirmation:'DELETE',code:123456},{confirmation:'DELETE',code:'12345'},{confirmation:'DELETE',code:'012345',userId:'other'},{confirmation:'DELETE',code:'012345',user_id:'other'},{confirmation:'DELETE',code:'012345',email:'other@example.test'}]) assert.equal(validDeletionConfirmation(body),false);
  assert.equal(sameVerifiedAccount('owner','owner'),true);
  assert.equal(sameVerifiedAccount('owner','other'),false);
  assert.equal(sameVerifiedAccount(undefined,undefined),false);
});
test('a selected cohort is not a grant and admin exception must be explicitly true',()=>{
  assert.equal(authorizedCohort(['Cohort I'],'Cohort I'),true);
  assert.equal(authorizedCohort(['Cohort I'],'Cohort II'),false);
  assert.equal(authorizedCohort([], 'Cohort II'),false);
  assert.equal(authorizedCohort([], 'Cohort II',true),true);
  assert.equal(authorizedCohort([], 'Cohort II','admin'),false);
});
test('frontend and migration use matching legal versions with a database-enforced registration trigger',()=>{
  const migration=fs.readFileSync(new URL('../supabase/migrations/20261219103000_legal_privacy.sql',import.meta.url),'utf8');
  const client=fs.readFileSync(new URL('../src/LegalControls.tsx',import.meta.url),'utf8');
  assert.ok(client.includes(versions.terms_version));
  assert.ok(migration.includes(versions.terms_version));
  assert.match(migration,/after insert on auth\.users/i);
  assert.match(migration,/accepted_at timestamptz not null default clock_timestamp\(\)/i);
  assert.match(migration,/revoke all on public\.isomo_legal_acceptances from public, anon, authenticated, service_role/i);
  assert.match(migration,/update storage\.buckets set public=false where id='avatars'/i);
});
