export const DOCUMENT_TYPES = Object.freeze(['Policy','Form','Report','Agreement','Certificate','Invoice','Letter','Minutes','Procedure','Other']);
export const DOCUMENT_STATUSES = Object.freeze(['Draft','Received','In Review','Pending Approval','Approved','Published','Archived','Expired']);
export const CONFIDENTIALITY_LEVELS = Object.freeze(['Public','Internal','Confidential','Restricted']);
export const TASK_PRIORITIES = Object.freeze(['Low','Normal','High','Urgent']);
export const TASK_STATUSES = Object.freeze(['Not Started','In Progress','Waiting','Completed','On Hold']);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isUuid(value) {
  return typeof value === 'string' && UUID.test(value);
}

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !DATE.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const nullable = (value, max) => text(value, max) || null;

export function buildDocumentPayload(input, userId, now = Date.now()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Provide valid document details.' };
  if (!isUuid(userId)) return { error: 'Your account could not be verified.' };
  const title = text(input.title, 180);
  if (title.length < 2) return { error: 'Enter a document title of at least two characters.' };
  const documentType = DOCUMENT_TYPES.includes(input.document_type) ? input.document_type : null;
  const status = DOCUMENT_STATUSES.includes(input.status) ? input.status : null;
  const confidentiality = CONFIDENTIALITY_LEVELS.includes(input.confidentiality) ? input.confidentiality : null;
  if (!documentType || !status || !confidentiality) return { error: 'Choose a valid document type, status and confidentiality level.' };
  const version = text(input.version || '1.0', 32);
  if (!version) return { error: 'Enter a document version.' };
  const storageUrl = text(input.storage_url, 2048);
  if (storageUrl && (!/^https:\/\//i.test(storageUrl) || !URL.canParse(storageUrl) || new URL(storageUrl).protocol !== 'https:')) {
    return { error: 'The document link must be a valid HTTPS address.' };
  }
  const reviewDate = text(input.review_date, 10);
  if (reviewDate && !isCalendarDate(reviewDate)) return { error: 'Enter a valid review date.' };
  const id = input.id == null || input.id === '' ? null : String(input.id);
  if (id && !isUuid(id)) return { error: 'The selected document could not be identified.' };
  const payload = {
    title,
    document_type: documentType,
    department: nullable(input.department, 120),
    owner_name: nullable(input.owner_name, 120),
    version,
    status,
    confidentiality,
    storage_url: storageUrl || null,
    review_date: reviewDate || null,
    notes: nullable(input.notes, 4000),
    updated_at: new Date(now).toISOString(),
  };
  if (!id) {
    payload.document_code = 'ISOMO-DOC-' + Number(now).toString(36).toUpperCase() + '-' + crypto.randomUUID().slice(0,6).toUpperCase();
    payload.created_by = userId;
  }
  return { id, payload };
}

export function buildTaskPayload(input, userId, now = Date.now()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Provide valid task details.' };
  if (!isUuid(userId)) return { error: 'Your account could not be verified.' };
  const action = text(input.action_required, 500);
  if (action.length < 2) return { error: 'Enter the action required.' };
  const priority = TASK_PRIORITIES.includes(input.priority) ? input.priority : null;
  if (!priority) return { error: 'Choose a valid task priority.' };
  const dueDate = text(input.due_date, 10);
  if (dueDate && !isCalendarDate(dueDate)) return { error: 'Enter a valid task due date.' };
  const documentId = text(input.document_id, 64);
  if (documentId && !isUuid(documentId)) return { error: 'Choose a valid linked document.' };
  return {
    payload: {
      task_code: 'ISOMO-TASK-' + Number(now).toString(36).toUpperCase() + '-' + crypto.randomUUID().slice(0,6).toUpperCase(),
      document_id: documentId || null,
      document_title: nullable(input.document_title, 180),
      action_required: action,
      assigned_to: nullable(input.assigned_to, 160),
      due_date: dueDate || null,
      priority,
      progress: 'Not Started',
      comments: nullable(input.comments, 2000),
      created_by: userId,
      updated_at: new Date(now).toISOString(),
    },
  };
}

export function buildTaskProgress(input) {
  if (!input || typeof input !== 'object' || !isUuid(String(input.id || ''))) return { error: 'Choose a valid task.' };
  if (!TASK_STATUSES.includes(input.progress)) return { error: 'Choose a valid task status.' };
  return { id: String(input.id), progress: input.progress };
}
