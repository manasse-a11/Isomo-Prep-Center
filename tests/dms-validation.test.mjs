import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDocumentPayload,
  buildTaskPayload,
  buildTaskProgress,
  isCalendarDate,
  isUuid,
} from '../supabase/functions/isomo-api/dms-validation.mjs';

const userId = '7f1f3c8a-32b4-4c6f-8e20-1e6e3e9b0d11';
const documentId = 'a2a9c4de-8e51-4e61-a4c0-b91d9c24a501';

test('accepts and normalises a valid document record', () => {
  const result = buildDocumentPayload({
    title: '  Student handbook  ',
    document_type: 'Policy',
    status: 'Published',
    confidentiality: 'Public',
    storage_url: 'https://example.org/handbook.pdf',
    review_date: '2027-03-15',
  }, userId, 1790000000000);
  assert.equal(result.error, undefined);
  assert.equal(result.payload.title, 'Student handbook');
  assert.equal(result.payload.created_by, userId);
  assert.match(result.payload.document_code, /^ISOMO-DOC-/);
});

test('rejects a missing or too-short document title', () => {
  assert.match(buildDocumentPayload({ title: ' ' }, userId).error, /title/i);
});

test('rejects non-HTTPS document links', () => {
  assert.match(buildDocumentPayload({ title: 'Handbook', document_type: 'Policy', status: 'Draft', confidentiality: 'Internal', storage_url: 'javascript:alert(1)' }, userId).error, /HTTPS/i);
});

test('rejects unsupported document workflow values', () => {
  assert.match(buildDocumentPayload({ title: 'Handbook', document_type: 'Policy', status: 'Published by AI', confidentiality: 'Internal' }, userId).error, /valid document/i);
});

test('rejects impossible review dates', () => {
  assert.equal(isCalendarDate('2027-02-29'), false);
  assert.match(buildDocumentPayload({ title: 'Handbook', document_type: 'Policy', status: 'Draft', confidentiality: 'Internal', review_date: '2027-02-29' }, userId).error, /date/i);
});

test('updates an existing document without changing its owner or document code', () => {
  const result = buildDocumentPayload({ id: documentId, title: 'Revised handbook', document_type: 'Policy', status: 'Draft', confidentiality: 'Internal' }, userId, 1790000000000);
  assert.equal(result.id, documentId);
  assert.equal('created_by' in result.payload, false);
  assert.equal('document_code' in result.payload, false);
});

test('accepts a valid task and links it to a document', () => {
  const result = buildTaskPayload({
    action_required: 'Review the student handbook',
    document_id: documentId,
    priority: 'High',
    due_date: '2027-04-01',
  }, userId, 1790000000000);
  assert.equal(result.error, undefined);
  assert.equal(result.payload.document_id, documentId);
  assert.equal(result.payload.created_by, userId);
});

test('rejects an invalid task document reference', () => {
  assert.match(buildTaskPayload({ action_required: 'Review', document_id: 'not-a-uuid', priority: 'Low' }, userId).error, /linked document/i);
});

test('accepts only known task progress values and valid task identifiers', () => {
  assert.deepEqual(buildTaskProgress({ id: documentId, progress: 'Completed' }), { id: documentId, progress: 'Completed' });
  assert.match(buildTaskProgress({ id: 'bad', progress: 'Completed' }).error, /valid task/i);
  assert.match(buildTaskProgress({ id: documentId, progress: 'Finished' }).error, /task status/i);
});

test('validates UUIDs before database operations', () => {
  assert.equal(isUuid(userId), true);
  assert.equal(isUuid('admin'), false);
});
