# ISOMO DET Prep — Complete Source Code

Repository: https://github.com/manasse-a11/isomo-det-prep
Branch: main

This master document collects the text-based source files. Binary assets remain in their original `public/` paths in the repository.


---

## FILE: `PYTHON_BACKEND.md`

```text
# ISOMO Python backend

This repository remains the live React + TypeScript PWA. The Python backend is added as a Vercel Python serverless function at `/api/python`; it does not replace the existing frontend or existing TypeScript API routes.

## Local development

1. Install Python 3.11 or newer.
2. Run the existing frontend with `npm install` and `npm run dev`.
3. Vercel's local CLI can run the Python function together with the frontend: `npx vercel dev`.
4. Set the same Supabase URL and anon key in your local environment that the existing app uses. Do not commit secrets.

## API routes

- `GET /api/python?action=health` — public service health check.
- `GET /api/python?action=vocabulary` — authenticated vocabulary list.
- `POST /api/python` with `{"action":"study_plan","weakestArea":"Writing","dailyMinutes":45,"targetScore":120}` — returns a seven-day plan.
- `POST /api/python` with `{"action":"analyse_response","area":"Writing","response":"Your practice response..." }` — returns a basic writing checklist.

Authenticated routes require `Authorization: Bearer <Supabase access token>`. The function verifies the token with Supabase Auth. It never accepts a service-role key from the browser and does not expose secrets.

## Call it from the existing React app

Use the already configured `api` helper from `src/lib.ts`:

```ts
const { data } = await api.post('/api/python', {
  action: 'study_plan',
  weakestArea: 'Writing',
  dailyMinutes: 45,
  targetScore: 120,
});
```

For vocabulary, use `fetch('/api/python?action=vocabulary', { headers: { Authorization: 'Bearer ' + session.access_token } })` after obtaining the current Supabase session.

## Deploy

Commit and push changes to the connected GitHub `main` branch. Vercel's existing Git integration will build and deploy the frontend and Python function together to the current project/domain. No separate app or paid Python hosting service is required. If the Vercel project does not have the Supabase URL and anon key available to server functions, add `SUPABASE_URL` and `SUPABASE_ANON_KEY` in Vercel Project Settings → Environment Variables using the same public project URL and anon key already used by the app. Never use the Supabase service-role key here.

```


---

## FILE: `api/ai-chat.ts`

```typescript
type ChatMessage = { role: 'user' | 'model'; parts: { text: string }[] };

const limits = new Map<string, { count: number; resetAt: number }>();

function reply(res: any, status: number, body: Record<string, unknown>) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8').json(body);
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return reply(res, 405, { error: 'Use POST to send a message.' });
  }

  const authorization = String(req.headers.authorization || '');
  const accessToken = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!accessToken || !supabaseUrl || !supabaseAnonKey) {
    return reply(res, 401, { error: 'Please sign in again to use the ISOMO AI Coach.' });
  }

  try {
    const identity = await fetch(supabaseUrl.replace(/\/$/, '') + '/auth/v1/user', {
      headers: { apikey: supabaseAnonKey, Authorization: 'Bearer ' + accessToken },
    });
    if (!identity.ok) return reply(res, 401, { error: 'Your session has expired. Please sign in again.' });
    const user = await identity.json();
    if (!user?.id) return reply(res, 401, { error: 'Your account could not be verified.' });

    const functionUrl = process.env.VITE_SUPABASE_FUNCTION_URL;
    if (functionUrl) {
      const access = await fetch(functionUrl.replace(/\/$/, '') + '/api/access/status', {
        headers: { apikey: supabaseAnonKey, Authorization: 'Bearer ' + accessToken },
      });
      if (access.ok) {
        const accessData = await access.json();
        if (accessData?.status && accessData.status !== 'approved') {
          return reply(res, 403, { error: 'AI Coach access is available after your ISOMO account is approved.' });
        }
      }
    }

    if (!geminiKey) {
      return reply(res, 503, {
        error: 'The in-app AI Coach is ready, but its secure Gemini key has not been added to the server yet. Ask the ISOMO administrator to add GEMINI_API_KEY in Vercel Project Settings → Environment Variables.',
        needsSetup: true,
      });
    }

    const now = Date.now();
    const previous = limits.get(user.id);
    if (previous && previous.resetAt > now && previous.count >= 12) {
      return reply(res, 429, { error: 'You have reached the short-term AI message limit. Please wait a minute and try again.' });
    }
    limits.set(user.id, previous && previous.resetAt > now
      ? { count: previous.count + 1, resetAt: previous.resetAt }
      : { count: 1, resetAt: now + 60_000 });

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const history: ChatMessage[] = messages
      .filter((m: any) => (m?.role === 'user' || m?.role === 'model') && typeof m?.text === 'string')
      .slice(-16)
      .map((m: any) => ({ role: m.role, parts: [{ text: String(m.text).slice(0, 7000) }] }));

    if (!history.length || history[history.length - 1].role !== 'user') {
      return reply(res, 400, { error: 'Write a message before sending it to your coach.' });
    }
    const totalChars = history.reduce((sum, item) => sum + item.parts[0].text.length, 0);
    if (totalChars > 30_000) return reply(res, 413, { error: 'This conversation is too long. Start a new chat to continue.' });

    const study = body.studyContext && typeof body.studyContext === 'object' ? body.studyContext : {};
    const studySummary = [
      'Programme focus: ' + String(study.programme || 'DET and SAT preparation').slice(0, 80),
      'Current English level: ' + String(study.level || 'Not specified').slice(0, 60),
      'Target DET score: ' + String(study.target || 'Not specified').slice(0, 20),
      'Daily study time: ' + String(study.minutes || 'Not specified').slice(0, 20),
      'Previous marks: ' + String(study.marks || 'Not provided').slice(0, 700),
      'Learning progress: ' + String(study.progress || 'Not provided').slice(0, 700),
    ].join('\n');

    const systemInstruction = [
      'You are ISOMO AI Study Coach, a patient, rigorous and encouraging tutor embedded inside ISOMO Prep Center.',
      'Support Duolingo English Test (DET), SAT, academic English, writing, reading, listening, speaking, vocabulary, grammar, research skills and study planning.',
      'Ask one question at a time during interactive drills and wait for the learner to answer. Give specific feedback using evidence from the learner\'s response. Explain corrections and provide a chance to retry.',
      'Use clear international English and adapt explanations to the learner\'s level. Be accurate, constructive and concise unless depth is requested.',
      'Never claim that practice estimates are official DET or College Board scores. Do not invent official rules, answer keys, citations or sources. State uncertainty honestly.',
      'Protect learner privacy. Do not ask for passwords, authentication codes, or unnecessary sensitive personal information.',
      'Use this learner context to personalise teaching, but do not repeat private profile details unless they are directly relevant:',
      studySummary,
    ].join('\n\n');

    const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
    const upstream = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: history,
          generationConfig: { temperature: 0.65, maxOutputTokens: 1400 },
        }),
      },
    );

    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      if (upstream.status === 429) {
        return reply(res, 429, { error: 'Gemini free-tier capacity is temporarily exhausted. Please wait and try again later.' });
      }
      console.error('Gemini request failed:', upstream.status, result?.error?.message || 'Unknown provider error');
      return reply(res, 502, { error: 'The AI service could not complete that response. Please try again shortly.' });
    }

    const answer = (result?.candidates?.[0]?.content?.parts || [])
      .map((part: any) => typeof part.text === 'string' ? part.text : '')
      .join('')
      .trim();
    if (!answer) return reply(res, 502, { error: 'The AI service returned an empty response. Please try again.' });
    return reply(res, 200, { text: answer, model });
  } catch (error: any) {
    console.error('ISOMO AI Coach error:', error?.message || error);
    return reply(res, 500, { error: 'The AI Coach encountered a temporary error. Please try again.' });
  }
}

```


---

## FILE: `api/python.py`

```python
"""ISOMO Prep Center Python API for Vercel.

This file is deployed alongside the existing React/Vite application.
It deliberately uses only Python's standard library so no paid service or
additional package is required.
"""
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
import json
import os
import re


VOCABULARY = [
    {"word": "abundant", "meaning": "existing in large quantities", "example": "The region has abundant natural resources."},
    {"word": "coherent", "meaning": "logical, clear, and well organised", "example": "Her essay presents a coherent argument."},
    {"word": "resilient", "meaning": "able to recover after difficulty", "example": "Resilient communities adapt to change."},
    {"word": "significant", "meaning": "important or large enough to matter", "example": "The study found a significant improvement."},
    {"word": "evaluate", "meaning": "to judge quality or importance carefully", "example": "Researchers evaluate evidence before drawing conclusions."},
    {"word": "sustainable", "meaning": "able to continue without exhausting resources", "example": "The school introduced sustainable farming practices."},
    {"word": "interpret", "meaning": "to explain the meaning of information", "example": "Readers interpret the author's central claim."},
    {"word": "contribute", "meaning": "to give or add something towards a result", "example": "Daily reading can contribute to stronger vocabulary."},
    {"word": "relevant", "meaning": "closely connected to the subject", "example": "Use relevant examples to support your answer."},
    {"word": "consequently", "meaning": "as a result; therefore", "example": "The sample was small; consequently, the findings were limited."},
]


def send_json(handler, status, payload):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    origin = handler.headers.get("Origin", "")
    allowed = {
        item.strip()
        for item in os.getenv(
            "ISOMO_ALLOWED_ORIGINS",
            "https://isomo-det-prep.vercel.app,http://localhost:5173",
        ).split(",")
        if item.strip()
    }
    if origin in allowed:
        handler.send_header("Access-Control-Allow-Origin", origin)
        handler.send_header("Vary", "Origin")
    handler.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey")
    handler.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    handler.end_headers()
    handler.wfile.write(body)


def read_json(handler):
    try:
        length = int(handler.headers.get("Content-Length", "0"))
    except ValueError:
        raise ValueError("Invalid request size.")
    if length < 1 or length > 20000:
        raise ValueError("Send a request between 1 byte and 20 KB.")
    raw = handler.rfile.read(length)
    try:
        data = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise ValueError("The request body must be valid JSON.")
    if not isinstance(data, dict):
        raise ValueError("The request body must be a JSON object.")
    return data


def verify_user(access_token):
    supabase_url = (
        os.getenv("SUPABASE_URL")
        or os.getenv("VITE_SUPABASE_URL")
        or ""
    ).rstrip("/")
    anon_key = os.getenv("SUPABASE_ANON_KEY") or os.getenv("VITE_SUPABASE_ANON_KEY") or ""
    if not supabase_url or not anon_key:
        raise RuntimeError("Supabase server configuration is missing.")
    request = Request(
        supabase_url + "/auth/v1/user",
        headers={
            "apikey": anon_key,
            "Authorization": "Bearer " + access_token,
            "Accept": "application/json",
        },
    )
    try:
        with urlopen(request, timeout=8) as response:
            user = json.loads(response.read().decode("utf-8"))
    except HTTPError as error:
        if error.code in (400, 401, 403):
            return None
        raise RuntimeError("Supabase could not verify the session.")
    except (URLError, TimeoutError):
        raise RuntimeError("Supabase is temporarily unavailable.")
    return user if isinstance(user, dict) and user.get("id") else None


def make_study_plan(data):
    area = str(data.get("weakestArea", "Reading")).strip().title()
    if area not in {"Reading", "Listening", "Writing", "Speaking", "Vocabulary", "Grammar"}:
        area = "Reading"
    try:
        minutes = int(data.get("dailyMinutes", 45))
        target = int(data.get("targetScore", 120))
    except (TypeError, ValueError):
        raise ValueError("dailyMinutes and targetScore must be numbers.")
    minutes = max(15, min(minutes, 240))
    target = max(10, min(target, 160))
    focus = {
        "Reading": ["Read one short academic passage", "Identify the main idea and two supporting details", "Complete a timed vocabulary-in-context drill"],
        "Listening": ["Listen to a short English clip twice", "Write a precise transcript of 3–5 sentences", "Summarise the speaker's main point aloud"],
        "Writing": ["Write one clear paragraph", "Revise sentence variety and transitions", "Edit grammar, spelling, and supporting examples"],
        "Speaking": ["Speak for 60–90 seconds on one prompt", "Listen to your recording and note pauses", "Repeat with clearer structure and examples"],
        "Vocabulary": ["Learn five useful academic words", "Write an original sentence for each word", "Review yesterday's words using active recall"],
        "Grammar": ["Review one grammar pattern", "Write five original example sentences", "Edit a short paragraph for accuracy"],
    }
    days = []
    for index in range(7):
        days.append({
            "day": index + 1,
            "focus": area if index in (0, 2, 4) else ("Integrated practice" if index == 6 else "Mixed skills"),
            "tasks": focus[area] if index in (0, 2, 4) else [
                "Complete a short timed DET-style task",
                "Review mistakes and write down the correction",
                "Practise one additional skill for balance",
            ],
            "minutes": minutes,
        })
    return {
        "title": "Your 7-day ISOMO study plan",
        "targetScore": target,
        "dailyMinutes": minutes,
        "priorityArea": area,
        "note": "This is a study plan, not a score prediction or an official DET assessment.",
        "days": days,
    }


def analyse_response(data):
    answer = str(data.get("response", "")).strip()
    area = str(data.get("area", "Writing")).strip().title()
    if len(answer) < 10:
        raise ValueError("Write at least 10 characters so the practice can be reviewed.")
    words = re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", answer)
    sentences = [part for part in re.split(r"[.!?]+", answer) if part.strip()]
    transitions = [
        word for word in ("however", "therefore", "moreover", "for example",
                          "consequently", "although", "in addition")
        if word in answer.lower()
    ]
    suggestions = []
    if len(words) < 35:
        suggestions.append("Develop the response with more explanation or a specific example.")
    if len(sentences) < 3:
        suggestions.append("Use several complete sentences to develop your ideas.")
    if not transitions:
        suggestions.append("Try a suitable transition to show how your ideas connect.")
    if not suggestions:
        suggestions.append("Review precision, grammar, and whether every sentence supports your main point.")
    return {
        "area": area,
        "wordCount": len(words),
        "sentenceCount": len(sentences),
        "transitionsFound": transitions,
        "suggestions": suggestions,
        "disclaimer": "This is a basic writing-support checklist, not an official DET score or a complete AI assessment.",
    }


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        send_json(self, 204, {})

    def do_GET(self):
        parsed = urlparse(self.path)
        action = parse_qs(parsed.query).get("action", [""])[0]
        if action == "health":
            return send_json(self, 200, {
                "ok": True,
                "service": "ISOMO Python API",
                "runtime": "Vercel Python serverless function",
                "version": "1.0.0",
            })
        token = self._token()
        if not token:
            return send_json(self, 401, {"error": "Please sign in to ISOMO first."})
        try:
            user = verify_user(token)
            if not user:
                return send_json(self, 401, {"error": "Your session has expired. Please sign in again."})
            if action == "vocabulary":
                return send_json(self, 200, {"items": VOCABULARY, "count": len(VOCABULARY)})
            return send_json(self, 400, {"error": "Unknown action. Try action=vocabulary or action=health."})
        except RuntimeError as error:
            return send_json(self, 503, {"error": str(error)})

    def do_POST(self):
        token = self._token()
        if not token:
            return send_json(self, 401, {"error": "Please sign in to ISOMO first."})
        try:
            user = verify_user(token)
            if not user:
                return send_json(self, 401, {"error": "Your session has expired. Please sign in again."})
            data = read_json(self)
            action = data.get("action")
            if action == "study_plan":
                return send_json(self, 200, make_study_plan(data))
            if action == "analyse_response":
                return send_json(self, 200, analyse_response(data))
            return send_json(self, 400, {"error": "Unknown action. Use study_plan or analyse_response."})
        except ValueError as error:
            return send_json(self, 400, {"error": str(error)})
        except RuntimeError as error:
            return send_json(self, 503, {"error": str(error)})
        except Exception:
            return send_json(self, 500, {"error": "The ISOMO Python service encountered an unexpected error."})

    def _token(self):
        value = self.headers.get("Authorization", "")
        return value[7:].strip() if value.startswith("Bearer ") else ""

    def log_message(self, format, *args):
        # Avoid logging request bodies or bearer tokens.
        return

```


---

## FILE: `backend/index.ts`

```typescript
import { router, json, error, db, requireAuth, requireAdminEmailAllowlist } from '@appdeploy/sdk';

const ADMIN_EMAILS = ['manasse@icircles.rw'];
export const handler = router({
  'GET /api/_healthcheck': [async () => json({ message: 'ISOMO DET Prep ready' })],
  'GET /api/profile': [
    requireAuth(),
    async ({ user }) => {
      const [record] = await db.get<{ cohort?: string }>('isomo_profiles', [user!.userId]);
      return json({ cohort: record?.cohort || null });
    },
  ],
  'POST /api/profile': [
    requireAuth(),
    async ({ body, user }) => {
      const cohort = String((body as { cohort?: string })?.cohort || '');
      const allowed = ['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'];
      if (!allowed.includes(cohort)) return error('Select a valid cohort.', 400);
      const id = user!.userId;
      const [created] = await db.tx.add('isomo_profiles', [{ id, cohort, updatedAt: Date.now() }]);
      if (!created) {
        const [updated] = await db.tx.update('isomo_profiles', [{ id, record: { cohort, updatedAt: Date.now() } }], { patch: true });
        if (!updated) return error('Could not save your cohort.', 503);
      }
      return json({ saved: true, cohort });
    },
  ],
  'GET /api/assignments': [
    requireAuth(),
    async ({ user }) => {
      const [profile] = await db.get<{ cohort?: string }>('isomo_profiles', [user!.userId]);
      if (!profile?.cohort) return json({ assignments: [] });
      const records = await db.list('isomo_assignments', { filter: { cohort: profile.cohort }, limit: 100 });
      return json({ assignments: records.items.sort((a: any, b: any) => b.createdAt - a.createdAt) });
    },
  ],
  'POST /api/assignments': [
    requireAuth(),
    requireAdminEmailAllowlist(ADMIN_EMAILS),
    async ({ body, user }) => {
      const input = body as { title?: string; url?: string; description?: string; cohort?: string };
      const title = String(input?.title || '').trim().slice(0, 120);
      const url = String(input?.url || '').trim();
      const description = String(input?.description || '').trim().slice(0, 400);
      const cohort = String(input?.cohort || '');
      const allowed = ['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'];
      if (!title || !/^https:\/\//i.test(url) || !allowed.includes(cohort)) return error('Provide a title, secure HTTPS resource link and valid cohort.', 400);
      const id = 'assign_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
      const [created] = await db.add('isomo_assignments', [{ id, title, url, description, cohort, assignedBy: user!.userId, createdAt: Date.now() }]);
      if (!created) return error('Could not assign this material.', 503);
      return json({ saved: true, id });
    },
  ],
  'GET /api/progress': [
    requireAuth(),
    async ({ user }) => {
      const [record] = await db.get<{ progress?: Record<string, number> }>('isomo_progress', [user!.userId]);
      return json({ progress: record?.progress || {} });
    },
  ],
  'POST /api/progress': [
    requireAuth(),
    async ({ body, user }) => {
      const input = body as { progress?: Record<string, number> };
      if (!input?.progress || typeof input.progress !== 'object' || Array.isArray(input.progress)) return error('A valid progress record is required.', 400);
      const id = user!.userId;
      const record = { progress: input.progress, updatedAt: Date.now() };
      const [created] = await db.tx.add('isomo_progress', [{ id, ...record }]);
      if (!created) {
        const [updated] = await db.tx.update('isomo_progress', [{ id, record }], { patch: true });
        if (!updated) return error('Could not save progress. Please retry.', 503);
      }
      return json({ saved: true });
    },
  ],
  'POST /api/activity': [
    requireAuth(),
    async ({ body, user }) => {
      const input = body as { activityType?: string; skill?: string; score?: number; details?: string };
      if (!input?.activityType || !['skill_practice', 'resource_opened', 'test_started', 'test_completed', 'recommendation_viewed'].includes(input.activityType)) return error('Invalid activity type.', 400);
      const id = user!.userId + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      const [created] = await db.add('isomo_activity', [{ id, userId: user!.userId, name: user!.name || user!.email || 'Student', activityType: input.activityType, skill: String(input.skill || '').slice(0, 80), score: typeof input.score === 'number' ? Math.max(0, Math.min(100, input.score)) : null, details: String(input.details || '').slice(0, 240), createdAt: Date.now() }]);
      if (!created) return error('Could not save this activity.', 503);
      return json({ saved: true });
    },
  ],
  'POST /api/assessment': [
    requireAuth(),
    async ({ body, user }) => {
      const input = body as { stage?: string; overall?: number; reading?: number; listening?: number; writing?: number; speaking?: number; items?: unknown[]; recommendations?: string[] };
      if (!input || !['baseline', 'midline', 'endline', 'practice'].includes(input.stage || '')) return error('Invalid assessment stage.', 400);
      const id = user!.userId + '_' + input.stage + '_' + Date.now().toString(36);
      const [created] = await db.add('isomo_assessments', [{ id, userId: user!.userId, name: user!.name || user!.email || 'Student', stage: input.stage, overall: Number(input.overall) || 0, reading: Number(input.reading) || 0, listening: Number(input.listening) || 0, writing: Number(input.writing) || 0, speaking: Number(input.speaking) || 0, items: Array.isArray(input.items) ? input.items.slice(0, 24) : [], recommendations: Array.isArray(input.recommendations) ? input.recommendations.slice(0, 8) : [], createdAt: Date.now() }]);
      if (!created) return error('Could not save the assessment report.', 503);
      return json({ saved: true });
    },
  ],
  'GET /api/journey': [
    requireAuth(),
    async ({ user }) => {
      const [record] = await db.get<{ stage?: string }>('isomo_journey', [user!.userId]);
      return json({ stage: record?.stage || 'baseline' });
    },
  ],
  'POST /api/journey': [
    requireAuth(),
    async ({ body, user }) => {
      const stage = String((body as { stage?: string })?.stage || '');
      if (!['baseline', 'skills', 'midline', 'endline', 'complete'].includes(stage)) return error('Invalid learning stage.', 400);
      const id = user!.userId;
      const [created] = await db.tx.add('isomo_journey', [{ id, stage, updatedAt: Date.now() }]);
      if (!created) {
        const [updated] = await db.tx.update('isomo_journey', [{ id, record: { stage, updatedAt: Date.now() } }], { patch: true });
        if (!updated) return error('Could not update your learning pathway.', 503);
      }
      return json({ saved: true, stage });
    },
  ],
  'GET /api/my-report': [
    requireAuth(),
    async ({ user }) => {
      const [activity, assessments] = await Promise.all([
        db.list('isomo_activity', { filter: { userId: user!.userId }, limit: 100 }),
        db.list('isomo_assessments', { filter: { userId: user!.userId }, limit: 50 }),
      ]);
      return json({ activity: activity.items, assessments: assessments.items });
    },
  ],
  'GET /api/teacher/overview': [
    requireAuth(),
    requireAdminEmailAllowlist(ADMIN_EMAILS),
    async () => {
      const [progress, activity, assessments, classes, members, profiles] = await Promise.all([
        db.list('isomo_progress', { limit: 500 }),
        db.list('isomo_activity', { limit: 500 }),
        db.list('isomo_assessments', { limit: 300 }),
        db.list('isomo_classes', { limit: 100 }),
        db.list('isomo_members', { limit: 500 }),
        db.list('isomo_profiles', { limit: 500 }),
      ]);
      const students = new Map<string, any>();
      for (const member of members.items as any[]) {
        students.set(member.userId, { userId: member.userId, name: member.name || 'Student', average: 0, skills: {}, lastActive: member.joinedAt || null, practiceCount: 0, assessments: [] });
      }
      for (const row of progress.items as any[]) {
        const vals = Object.entries(row.progress || {}).filter(([k, v]: any) => !k.startsWith('_') && typeof v === 'number');
        students.set(row.id, { userId: row.id, name: row.name || 'Student', average: vals.length ? Math.round(vals.reduce((n: number, [, v]: any) => n + v, 0) / vals.length) : 0, skills: Object.fromEntries(vals), lastActive: row.updatedAt || null, practiceCount: 0, assessments: [] });
      }
      for (const row of activity.items as any[]) {
        const s = students.get(row.userId) || { userId: row.userId, name: row.name || 'Student', average: 0, skills: {}, lastActive: null, practiceCount: 0, assessments: [] };
        s.practiceCount += 1; s.lastActive = Math.max(s.lastActive || 0, row.createdAt || 0); students.set(row.userId, s);
      }
      for (const row of assessments.items as any[]) {
        const s = students.get(row.userId) || { userId: row.userId, name: row.name || 'Student', average: 0, skills: {}, lastActive: null, practiceCount: 0, assessments: [] };
        s.assessments.push({ stage: row.stage, overall: row.overall, reading: row.reading, listening: row.listening, writing: row.writing, speaking: row.speaking, createdAt: row.createdAt, recommendations: row.recommendations || [] });
        s.lastActive = Math.max(s.lastActive || 0, row.createdAt || 0); students.set(row.userId, s);
      }
      const cohortByUser = new Map((profiles.items as any[]).map(p => [p.id, p.cohort]));
      const studentRows = Array.from(students.values()).map(s => {
        s.assessments.sort((a: any, b: any) => a.createdAt - b.createdAt);
        const lowSkills = Object.entries(s.skills).filter(([, v]: any) => v < 70).sort((a: any, b: any) => a[1] - b[1]).map(([k, v]) => ({ skill: k, score: v }));
        const baseline = s.assessments.find((a: any) => a.stage === 'baseline');
        const latest = [...s.assessments].filter((a: any) => ['midline','endline'].includes(a.stage)).pop();
        return { ...s, cohort: cohortByUser.get(s.userId) || null, growth: baseline && latest ? latest.overall - baseline.overall : null, supportNeeds: lowSkills.slice(0, 4) };
      }).sort((a, b) => a.average - b.average);
      return json({ students: studentRows, activities: activity.items.sort((a: any, b: any) => b.createdAt - a.createdAt).slice(0, 100), assessments: assessments.items.sort((a: any, b: any) => b.createdAt - a.createdAt).slice(0, 100), classes: classes.items, memberCount: members.items.length, activityCount: activity.items.length });
    },
  ],
  'POST /api/classes': [
    requireAuth(),
    requireAdminEmailAllowlist(ADMIN_EMAILS),
    async ({ body, user }) => {
      const input = body as { className?: string };
      const className = String(input?.className || '').trim().slice(0, 100);
      if (!className) return error('A class name is required.', 400);
      const code = Math.random().toString(36).slice(2, 8).toUpperCase();
      const [id] = await db.add('isomo_classes', [{ id: code, code, className, ownerId: user!.userId, ownerName: user!.name || user!.email || 'Teacher', createdAt: Date.now() }]);
      if (!id) return error('Could not create the class. Please try again.', 503);
      return json({ code, className });
    },
  ],
  'GET /api/classes': [
    requireAuth(),
    async ({ user }) => {
      const [owned, memberships] = await Promise.all([
        db.list('isomo_classes', { filter: { ownerId: user!.userId }, limit: 100 }),
        db.list('isomo_members', { filter: { userId: user!.userId }, limit: 100 }),
      ]);
      const joined = memberships.items.length ? await db.get('isomo_classes', memberships.items.map((x: any) => String(x.classCode))) : [];
      return json({ owned: owned.items, joined: joined.filter(Boolean) });
    },
  ],
  'POST /api/classes/join': [
    requireAuth(),
    async ({ body, user }) => {
      const code = String((body as { code?: string })?.code || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{5,8}$/.test(code)) return error('Enter a valid class code.', 400);
      const [klass] = await db.get<{ code: string; className: string }>('isomo_classes', [code]);
      if (!klass) return error('Class not found.', 404);
      const id = code + '_' + user!.userId;
      const [created] = await db.add('isomo_members', [{ id, classCode: code, userId: user!.userId, name: user!.name || user!.email || 'Student', joinedAt: Date.now() }]);
      return json({ joined: true, alreadyMember: !created, className: klass.className });
    },
  ],
  'GET /api/classes/:code/report': [
    requireAuth(),
    requireAdminEmailAllowlist(ADMIN_EMAILS),
    async ({ params, user }) => {
      const code = String(params.code || '').toUpperCase();
      const [klass] = await db.get<{ ownerId: string; className: string }>('isomo_classes', [code]);
      if (!klass || klass.ownerId !== user!.userId) return error('Class report access denied.', 403);
      const members = await db.list('isomo_members', { filter: { classCode: code }, limit: 100 });
      const records = await Promise.all(members.items.map((m: any) => db.get<{ progress?: Record<string, number> }>('isomo_progress', [m.userId])));
      const students = members.items.map((m: any, i: number) => {
        const p = records[i][0]?.progress || {};
        const values = Object.values(p).filter((v: any) => typeof v === 'number');
        return { userId: m.userId, name: m.name, average: values.length ? Math.round(values.reduce((a: number, b: any) => a + b, 0) / values.length) : 0, mastered: values.filter((v: any) => v >= 80).length };
      });
      return json({ className: klass.className, students });
    },
  ],
,

  'GET /api/vocabulary': [requireAuth(), async ({ user }) => {
    const [record] = await db.get<{ words?: unknown[] }>('isomo_vocabulary', [user!.userId]);
    return json({ words: Array.isArray(record?.words) ? record.words : [] });
  }],
  'POST /api/vocabulary': [requireAuth(), async ({ body, user }) => {
    const input = body as { words?: any[] };
    if (!Array.isArray(input?.words) || input.words.length > 300) return error('A valid vocabulary list is required (maximum 300 words).', 400);
    const words = input.words.slice(0,300).map((w:any)=>({id:String(w.id||'').slice(0,80),word:String(w.word||'').trim().slice(0,80),meaning:String(w.meaning||'').trim().slice(0,240),example:String(w.example||'').slice(0,300),dueAt:Math.max(0,Number(w.dueAt)||Date.now()),interval:Math.max(0,Math.min(30,Number(w.interval)||0)),addedAt:Math.max(0,Number(w.addedAt)||Date.now())})).filter(w=>w.id&&w.word&&w.meaning);
    const id=user!.userId, record={words,updatedAt:Date.now()};
    const [created]=await db.tx.add('isomo_vocabulary',[{id,...record}]);
    if(!created){const [updated]=await db.tx.update('isomo_vocabulary',[{id,record}],{patch:true});if(!updated)return error('Could not save your vocabulary notebook.',503);}
    return json({saved:true,count:words.length});
  }],
  'GET /api/announcements': [requireAuth(), async ({ user }) => {
    const [profile]=await db.get<{cohort?:string}>('isomo_profiles',[user!.userId]);
    const records=await db.list('isomo_announcements',{limit:100});
    const announcements=records.items.filter((a:any)=>a.published!==false&&(!a.cohort||a.cohort===profile?.cohort)).sort((a:any,b:any)=>b.createdAt-a.createdAt).slice(0,30);
    return json({announcements});
  }],
  'POST /api/announcements': [requireAuth(), requireAdminEmailAllowlist(ADMIN_EMAILS), async ({ body, user }) => {
    const input=body as {title?:string;message?:string;cohort?:string}, title=String(input?.title||'').trim().slice(0,120), message=String(input?.message||'').trim().slice(0,1000), cohort=String(input?.cohort||'');
    const allowed=['','Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'];
    if(!title||!message||!allowed.includes(cohort))return error('Provide a title, message and valid cohort.',400);
    const id='announcement_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7);
    const [created]=await db.add('isomo_announcements',[{id,title,message,cohort:cohort||null,published:true,createdBy:user!.userId,createdAt:Date.now()}]);
    if(!created)return error('Could not publish the announcement.',503);
    return json({published:true,id});
  }],
});
```


---

## FILE: `backend/realtime-subscribers.ts`

```typescript
import { db, ws, json, error } from '@appdeploy/sdk';

const SUBSCRIPTIONS_TABLE = 'entity_subscriptions';

export type SubscriptionRecord = {
  id: string;
  entity_type: string;
  entity_id: string;
  connection_id: string;
  created_at: number;
};

async function listSubscriptions(): Promise<SubscriptionRecord[]> {
  const { items } = await db.list(SUBSCRIPTIONS_TABLE, { limit: 1000 });
  return items as SubscriptionRecord[];
}

export async function removeSubscriptionsByConnection(connectionId: string) {
  const items = await listSubscriptions();
  const matchIds = items
    .filter(item => item.connection_id === connectionId)
    .map(item => item.id);
  if (matchIds.length > 0) {
    await db.delete(SUBSCRIPTIONS_TABLE, matchIds);
  }
}

export async function addSubscription(
  entityType: string,
  entityId: string,
  connectionId: string
) {
  await db.add(SUBSCRIPTIONS_TABLE, [
    {
      entity_type: entityType,
      entity_id: entityId,
      connection_id: connectionId,
      created_at: Date.now(),
    },
  ]);
}

export async function removeSubscriptions(
  entityType: string,
  entityId: string,
  connectionId: string
) {
  const items = await listSubscriptions();
  const matchIds = items
    .filter(
      item =>
        item.entity_type === entityType &&
        item.entity_id === entityId &&
        item.connection_id === connectionId
    )
    .map(item => item.id);
  if (matchIds.length > 0) {
    await db.delete(SUBSCRIPTIONS_TABLE, matchIds);
  }
}

export async function notifySubscribers(
  entityType: string,
  entityId: string,
  payload: unknown,
  excludeConnectionId?: string
) {
  const items = await listSubscriptions();
  const targets = items
    .filter(
      item => item.entity_type === entityType && item.entity_id === entityId
    )
    .map(item => item.connection_id)
    .filter(id => id !== excludeConnectionId);
  const targetConnectionIds = Array.from(new Set(targets));

  if (targetConnectionIds.length === 0) {
    return;
  }

  await ws.send(targetConnectionIds, {
    v: 1,
    type: 'entity.update',
    payload: {
      entity_type: entityType,
      entity_id: entityId,
      data: payload,
    },
  });
}

export const realtimeSubscriptionRoutes = {
  'POST /api/subscriptions': [
    async ({ body }) => {
      const { entity_type, entity_id, connection_id } = (body || {}) as Record<
        string,
        string
      >;
      if (!entity_type || !entity_id || !connection_id) {
        return error('entity_type, entity_id, connection_id are required');
      }
      await addSubscription(entity_type, entity_id, connection_id);
      return json({ ok: true });
    },
  ],

  'POST /api/subscriptions/remove': [
    async ({ body }) => {
      const { entity_type, entity_id, connection_id } = (body || {}) as Record<
        string,
        string
      >;
      if (!entity_type || !entity_id || !connection_id) {
        return error('entity_type, entity_id, connection_id are required');
      }
      await removeSubscriptions(entity_type, entity_id, connection_id);
      return json({ ok: true });
    },
  ],
};

```


---

## FILE: `backend/realtime.ts`

```typescript
import { removeSubscriptionsByConnection } from './realtime-subscribers';

export const realtime = async (event: any) => {
  let msg: any = {};
  try {
    msg = JSON.parse(event.body || '{}');
  } catch {}

  if (msg.type === 'system.connected') {
    return { statusCode: 200 };
  }

  if (msg.type === 'system.disconnected') {
    const connectionId = msg.payload?.connection_id;
    if (connectionId) {
      await removeSubscriptionsByConnection(connectionId);
    }
    return { statusCode: 200 };
  }

  return { statusCode: 200 };
};

```


---

## FILE: `index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#ffffff" />
    <meta name="description" content="Prepare confidently with ISOMO Academy Prep Center." />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="icon" type="image/svg+xml" href="/icon.svg" />
    <link rel="apple-touch-icon" href="/icon.svg" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="ISOMO Prep Center" />
    <title>ISOMO Academy Prep Center</title>
    <style>
      #isomo-startup { min-height:100vh;display:grid;place-items:center;padding:24px;background:#f4f7f8;color:#163848;font:16px system-ui,sans-serif }
      #isomo-startup-card { max-width:440px;padding:28px;background:#fff;border-radius:18px;box-shadow:0 10px 40px #16384816;text-align:center }
      #isomo-startup-card h1 { font-size:22px;margin:0 0 10px }
      #isomo-startup-card p { line-height:1.6;color:#61757c }
      #isomo-startup-error { text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f4f7;padding:12px;border-radius:9px;color:#8b2d27;font-size:13px }
      #isomo-startup-card button { background:#126f73;color:white;border:0;padding:12px 18px;border-radius:9px;font-weight:700 }
    </style>
    <script>
      (function(){
        var started=false;
        function showError(message){
          var root=document.getElementById('root');
          if(!root)return;
          if(root.querySelector('#isomo-startup-error'))return;
          root.innerHTML='<div id="isomo-startup"><section id="isomo-startup-card"><h1>ISOMO could not start</h1><p>The app has caught a startup error instead of leaving a blank screen. Please reload, or send this message to the app administrator.</p><pre id="isomo-startup-error"></pre><button onclick="location.reload()">Reload app</button></section></div>';
          var detail=root.querySelector('#isomo-startup-error');if(detail)detail.textContent=String(message||'Unknown startup error');
        }
        window.addEventListener('error',function(e){if(e.message||e.error)showError((e.message||e.error)+(e.filename?'\\nFile: '+e.filename:'')+(e.lineno?'\\nLine: '+e.lineno:''));});
        window.addEventListener('unhandledrejection',function(e){showError(e.reason&&e.reason.message||e.reason||'Unhandled promise rejection');});
        window.__ISOMO_APP_STARTED__=function(){started=true;};
        window.addEventListener('load',function(){setTimeout(function(){
          if(!started){
            showError('The app script loaded but React did not mount. This can be caused by a blocked script, stale browser cache, or a startup failure.');
          }
        },9000);});
      })();
    </script>
  </head>
  <body>
    <div id="root"><div id="isomo-startup"><section id="isomo-startup-card"><h1>ISOMO Prep Center</h1><p>Loading your learning centre…</p><button onclick="location.reload()">Reload</button></section></div></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```
