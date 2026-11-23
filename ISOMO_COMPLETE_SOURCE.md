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


---

## FILE: `package.json`

```json
{
  "name": "vite-react-app",
  "private": true,
  "version": "0.0.1",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "lucide-react": "^0.469.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "@supabase/supabase-js": "2.95.0"
  },
  "optionalDependencies": {
    "@rollup/rollup-linux-x64-gnu": "^4.0.0"
  },
  "devDependencies": {
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^4.3.0",
    "autoprefixer": "^10.4.0",
    "postcss": "^8.4.0",
    "tailwindcss": "^3.4.0",
    "typescript": "^5.7.0",
    "vite": "^6.0.0"
  }
}

```


---

## FILE: `postcss.config.js`

```js
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};

```


---

## FILE: `public/manifest.webmanifest`

```webmanifest
{
  "id": "/",
  "name": "ISOMO Prep Center",
  "short_name": "ISOMO",
  "description": "DET and SAT preparation, games, learning library, AI study coaching and scholar community.",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "orientation": "portrait-primary",
  "background_color": "#ffffff",
  "theme_color": "#ffffff",
  "categories": [
    "education",
    "productivity"
  ],
  "icons": [
    {
      "src": "/icon.svg",
      "sizes": "any",
      "type": "image/svg+xml",
      "purpose": "any"
    }
  ]
}
```


---

## FILE: `public/sw.js`

```js
const CACHE_NAME = 'isomo-prep-center-shell-v7';
const APP_SHELL = ['/', '/icon.svg', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith('isomo-prep-center-shell-') && key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  if (/\.(?:js|css|svg|woff2?)$/i.test(url.pathname) || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const response = await fetch(request);
          if (response.ok) await cache.put(request, response.clone());
          return response;
        } catch (error) {
          const cached = await cache.match(request);
          if (cached) return cached;
          throw error;
        }
      })
    );
  }
});

```


---

## FILE: `src/AIStudyCoach.tsx`

```tsx
import {useEffect,useMemo,useRef,useState,type KeyboardEvent} from 'react';
import {Bot,Send,Trash2,BookOpen,Mic,PenLine,Headphones,Volume2,Sparkles,ShieldCheck,GraduationCap,Target,Clock3,BarChart3,ClipboardCheck,Loader2} from 'lucide-react';
import {supabase} from './lib';

type ChatLine={role:'user'|'model';text:string;time:number};
const tasks=[
 {label:'Speaking: describe a photo',icon:Mic,prompt:'Run a DET-style Describe the Photo speaking drill. Present one vivid but realistic scene in words, give me 30 seconds to prepare and 90 seconds to respond. Wait for my answer. Then assess relevance, detail, organisation, grammar, vocabulary and fluency. Give me one focused repeat drill.'},
 {label:'Speaking: extended response',icon:Mic,prompt:'Coach me through a DET-style extended speaking response. Ask one open question, wait for my complete answer and then give criterion-based feedback on idea development, coherence, grammatical range, vocabulary precision and fluency. Show a stronger outline and ask me to try again.'},
 {label:'Interactive speaking',icon:Mic,prompt:'Simulate an interactive speaking conversation. Ask one natural follow-up question at a time. Adapt each next question to my previous answer. After five turns, evaluate responsiveness, clarity, elaboration, grammar and vocabulary.'},
 {label:'Writing: photo description',icon:PenLine,prompt:'Give me one DET-style photo-description writing task. Describe a realistic image in words, wait for my response, then review accuracy, specificity, sentence variety, grammar, vocabulary and mechanics. Quote errors and ask me to revise.'},
 {label:'Writing: extended response',icon:PenLine,prompt:'Act as a rigorous DET writing tutor. Give me a realistic opinion or experience prompt. Wait for my draft. Assess task fulfilment, development, organisation, cohesion, grammar, vocabulary and mechanics separately. Identify the three most important revisions, explain each and ask for a revised version.'},
 {label:'Reading comprehension',icon:BookOpen,prompt:'Give me a challenging academic reading passage of 180–230 words followed by questions on main idea, supporting detail, inference, vocabulary in context and author purpose. Ask one question at a time and do not reveal answers early.'},
 {label:'Listening and note-taking',icon:Headphones,prompt:'Create a natural academic mini-lecture or conversation suitable for text-to-speech. Ask five questions about key details, sequence, inference, speaker purpose and summary. After I answer, diagnose missed information and teach me a note-taking method.'},
 {label:'Vocabulary and collocations',icon:Sparkles,prompt:'Teach me five high-utility academic English words. For each, give pronunciation guidance, part of speech, plain-English definition, common collocations, one natural example and a common misuse. Quiz me in context.'},
 {label:'Grammar clinic',icon:ClipboardCheck,prompt:'Diagnose my English grammar through a short adaptive quiz. Test sentence boundaries, verb tense and agreement, articles, prepositions, clauses, punctuation and complex sentence construction. Ask one item at a time, explain corrections and finish with a personalised drill.'},
 {label:'Seven-day study plan',icon:GraduationCap,prompt:'Build a practical seven-day preparation plan using my target, current level, daily study time and weakest skills. Specify each day’s task, time allocation, success criteria, free resources and reflection question. Do not promise a score outcome.'},
 {label:'Full diagnostic',icon:BarChart3,prompt:'Conduct a balanced English diagnostic for DET preparation. Test reading, listening, writing and speaking with one task at a time. Do not give hints before my response. At the end provide a cautious skill profile, three priorities and a two-week practice sequence. Do not claim this is an official DET score.'},
 {label:'SAT Reading & Writing',icon:BookOpen,prompt:'Coach me for the digital SAT Reading and Writing section. Give me one original, challenging question at a time across Information and Ideas, Craft and Structure, Expression of Ideas and Standard English Conventions. Wait for my answer, explain the evidence and why distractors are wrong, and adapt difficulty.'},
 {label:'SAT Math',icon:BarChart3,prompt:'Coach me for digital SAT Math. Give me one original question at a time across Algebra, Advanced Math, Problem-Solving and Data Analysis, and Geometry and Trigonometry. Wait for my answer, show a clear solution, explain common traps and adapt difficulty.'},
 {label:'Research and academic English',icon:BookOpen,prompt:'Help me improve academic English for university study. Teach me to distinguish claims from evidence, practise paraphrasing without plagiarism, evaluate source credibility and write a concise synthesis. Ask me to attempt each step before giving feedback.'}
];
const greeting:ChatLine={role:'model',text:'Hello! I’m your ISOMO AI Study Coach. We can work on DET, SAT, academic English, writing, reading, speaking, grammar or a study plan. Choose a guided activity or ask me anything to begin.',time:Date.now()};

export default function AIStudyCoach({user,priorMarks,progress,onPractice}:any){
 const [programme,setProgramme]=useState('DET');
 const [task,setTask]=useState(0);
 const [target,setTarget]=useState('120');
 const [minutes,setMinutes]=useState('45');
 const [level,setLevel]=useState('Upper-intermediate');
 const [extra,setExtra]=useState('');
 const [draft,setDraft]=useState('');
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [messages,setMessages]=useState<ChatLine[]>([greeting]);
 const [showProfile,setShowProfile]=useState(false);
 const endRef=useRef<HTMLDivElement|null>(null);
 const textareaRef=useRef<HTMLTextAreaElement|null>(null);
 const storageKey='isomo-ai-coach-'+String(user?.userId||user?.email||'scholar');
 const marks=useMemo(()=>priorMarks&&typeof priorMarks==='object'?Object.entries(priorMarks).filter(([k,v]:any)=>!String(k).startsWith('_')&&v!==''&&Number.isFinite(Number(v))).map(([k,v])=>k+': '+v).join(', '):'',[priorMarks]);
 const progressSummary=useMemo(()=>progress&&typeof progress==='object'?Object.entries(progress).filter(([k,v]:any)=>!String(k).startsWith('_')&&Number.isFinite(Number(v))).slice(0,10).map(([k,v])=>k+': '+v).join(', '):'',[progress]);
 const studyContext=useMemo(()=>({programme,level,target,minutes,marks:marks||'No previous marks entered',progress:progressSummary||'No progress data yet'}),[programme,level,target,minutes,marks,progressSummary]);

 useEffect(()=>{
  try{const saved=localStorage.getItem(storageKey);if(saved){const parsed=JSON.parse(saved);if(Array.isArray(parsed)&&parsed.length)setMessages(parsed.slice(-60));}}
  catch{/* Start a fresh local conversation if saved history is unavailable. */}
 },[storageKey]);
 useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify(messages.slice(-60)));}catch{/* Storage may be disabled or full. */}},[messages,storageKey]);
 useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth',block:'end'});},[messages,busy]);

 const send=async(textOverride?:string)=>{
  const text=(textOverride??draft).trim();
  if(!text||busy)return;
  const userLine:ChatLine={role:'user',text,time:Date.now()};
  const next=[...messages,userLine].slice(-60);
  setMessages(next);setDraft('');setNotice('');setBusy(true);
  try{
   const {data:{session},error}=await supabase.auth.getSession();
   if(error||!session?.access_token)throw new Error('Your sign-in session has expired. Please sign in again.');
   const response=await fetch('/api/ai-chat',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({messages:next.filter(m=>m!==greeting).slice(-16).map(m=>({role:m.role,text:m.text})),studyContext})});
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(result.error||'The AI Coach could not respond. Please try again.');
   setMessages(current=>[...current,{role:'model',text:String(result.text||''),time:Date.now()}].slice(-60));
  }catch(error:any){
   setNotice(error?.message||'A connection error occurred. Please try again.');
  }finally{setBusy(false);textareaRef.current?.focus();}
 };
 const startTask=()=>send(tasks[task].prompt+(extra.trim()?'\n\nMy additional context: '+extra.trim():''));
 const clearChat=()=>{
  if(!window.confirm('Clear this conversation from this device?'))return;
  setMessages([{...greeting,time:Date.now()}]);setNotice('');
 };
 const speak=(text:string)=>{
  if(!('speechSynthesis' in window)){setNotice('Read aloud is not available in this browser.');return;}
  window.speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang='en-US';utterance.rate=0.94;window.speechSynthesis.speak(utterance);
 };
 const stopSpeaking=()=>window.speechSynthesis?.cancel();
 const handleKey=(event:KeyboardEvent<HTMLTextAreaElement>)=>{
  if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();void send();}
 };

 return <div className="page ai-coach-page ai-workspace">
  <div className="page-intro"><div className="eyebrow dark">ISOMO INTELLIGENCE · BUILT INTO PREP CENTER</div><h1>Your AI Study Coach.</h1><p>Ask questions, practise and receive personalised feedback without leaving ISOMO Prep Center.</p></div>
  <section className="ai-workspace-banner"><span><Bot size={24}/></span><div><strong>Gemini AI · In-app tutor</strong><p>Your conversation stays in this workspace. The assistant uses your selected study context to personalise support.</p></div><span className="ai-workspace-badge"><ShieldCheck size={14}/> Secure server connection</span></section>
  <div className="ai-study-profile ai-workspace-settings">
   <div className="ai-study-profile-head"><div><div className="eyebrow dark">YOUR LEARNING CONTEXT</div><h3><Target size={17}/> Personalise your coach</h3></div><button type="button" className="text-button" onClick={()=>setShowProfile(!showProfile)}>{showProfile?'Hide settings':'Edit settings'}</button></div>
   <div className="ai-profile-fields">
    <label>Programme<select value={programme} onChange={e=>setProgramme(e.target.value)}><option>DET</option><option>SAT</option><option>General academic English</option></select></label>
    <label>Current level<select value={level} onChange={e=>setLevel(e.target.value)}><option>Beginner</option><option>Elementary</option><option>Intermediate</option><option>Upper-intermediate</option><option>Advanced</option></select></label>
    {programme==='DET'&&<label>Target DET score<select value={target} onChange={e=>setTarget(e.target.value)}>{['85','95','105','115','120','125','130','135','140','145','150','155','160'].map(x=><option key={x}>{x}</option>)}</select></label>}
    <label>Daily study time<select value={minutes} onChange={e=>setMinutes(e.target.value)}>{['15','30','45','60','90','120'].map(x=><option key={x} value={x}>{x} minutes</option>)}</select></label>
   </div>
   {showProfile&&<div className="ai-score-context"><strong>Previous skill marks</strong><p>{marks||'No previous marks have been entered.'}</p><strong>Recorded learning progress</strong><p>{progressSummary||'No progress data is available yet.'}</p><small>Only relevant learning context is sent to Gemini with your message. Do not include passwords or highly sensitive personal information.</small></div>}
  </div>
  <div className="ai-workspace-grid">
   <aside className="panel ai-guided-panel">
    <div className="eyebrow dark">GUIDED PRACTICE</div><h3><Sparkles size={18}/> Choose a learning activity</h3>
    <div className="ai-task-grid">{tasks.map((t,i)=>{const Icon=t.icon;return <button type="button" key={t.label} className={'ai-task-button '+(task===i?'selected':'')} onClick={()=>setTask(i)}><Icon size={16}/><span>{t.label}</span></button>})}</div>
    <label className="ai-prompt-label" htmlFor="ai-extra-context">Add a focus or question (optional)</label>
    <textarea id="ai-extra-context" className="ai-prompt-textarea" rows={3} value={extra} onChange={e=>setExtra(e.target.value)} placeholder="What would you like the coach to focus on?"/>
    <button type="button" className="btn primary full" disabled={busy} onClick={startTask}><Sparkles size={15}/> Start guided activity</button>
    <div className="ai-edge-tip"><strong>Read responses aloud</strong><span>Use the speaker control on any AI response to hear natural English pronunciation.</span></div>
   </aside>
   <section className="panel ai-chat-panel">
    <div className="ai-chat-header"><div><div className="eyebrow dark">LIVE LEARNING CONVERSATION</div><h3><span className="ai-online-dot"/> ISOMO AI Coach</h3><small>Gemini · {programme} support · Chat stays inside the app</small></div><button type="button" className="ai-clear-button" onClick={clearChat} disabled={busy} title="Clear conversation"><Trash2 size={16}/><span>Clear</span></button></div>
    <div className="ai-chat-messages" aria-live="polite">
     {messages.map((message,index)=><div key={message.time+'-'+index} className={'ai-chat-row '+(message.role==='user'?'from-user':'from-coach')}><div className="ai-chat-avatar">{message.role==='user'?'You':<Bot size={17}/>}</div><div className="ai-chat-bubble"><div className="ai-chat-message-text">{message.text}</div>{message.role==='model'&&<button type="button" className="ai-speak-button" onClick={()=>speak(message.text)}><Volume2 size={14}/> Read aloud</button>}<time>{new Date(message.time).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time></div></div>)}
     {busy&&<div className="ai-chat-row from-coach"><div className="ai-chat-avatar"><Bot size={17}/></div><div className="ai-chat-bubble ai-thinking"><Loader2 size={16}/> Thinking and preparing your response…</div></div>}
     <div ref={endRef}/>
    </div>
    {notice&&<div className="ai-chat-notice" role="status">{notice}</div>}
    <div className="ai-chat-compose"><textarea ref={textareaRef} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={handleKey} rows={2} maxLength={7000} placeholder="Ask your coach anything… (Enter to send, Shift + Enter for a new line)" disabled={busy}/><button type="button" className="ai-send-button" onClick={()=>void send()} disabled={busy||!draft.trim()} aria-label="Send message">{busy?<Loader2 size={19}/>:<Send size={19}/>}</button></div>
    <div className="ai-chat-foot"><span><ShieldCheck size={13}/> Your chat history is stored on this device.</span><span>AI can make mistakes. Verify important information.</span></div>
   </section>
  </div>
  <section className="panel ai-local-practice"><div className="eyebrow dark">MORE PRACTICE INSIDE ISOMO</div><h3>Turn feedback into progress</h3><p>Continue with targeted exercises in the learning centre. Your practice records remain connected to your ISOMO account.</p><div className="ai-quick-links"><button onClick={()=>onPractice('Speaking')}><Mic size={15}/> Speaking practice</button><button onClick={()=>onPractice('Writing')}><PenLine size={15}/> Writing practice</button><button onClick={()=>onPractice('Reading')}><BookOpen size={15}/> Reading practice</button><button onClick={()=>onPractice('Listening')}><Headphones size={15}/> Listening practice</button></div></section>
  <p className="ai-coach-disclaimer">Gemini is provided through Google’s free API tier when available. Usage limits and model availability are controlled by Google. Do not enter passwords, authentication codes or sensitive personal records. ISOMO practice estimates are not official DET or SAT scores.</p>
 </div>;
}

```


---

## FILE: `src/App.tsx`

```tsx
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { api, auth, supabase } from './lib';
import TeacherDashboard from './TeacherDashboard';
import StudentGrowthDashboard from './StudentGrowthDashboard';
import LearningToolkit from './LearningToolkit';
import AIStudyCoach from './AIStudyCoach';
import MotivationHub from './MotivationHub';
import GameZone from './WordArcade';
import SATCenter from './SATCenter';
import SkillCheckpoint from './SkillCheckpoint';
import StudySubmission from './StudySubmission';
import CohortChat from './CohortChat';
import FloatingFocusMusic from './FloatingFocusMusic';
import AppSettings from './AppSettings';
import LanguageLearning from './LanguageLearning';
import ProjectsHub from './ProjectsHub';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Gamepad2,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Headphones,
  Library,
  Home,
  Menu,
  Mic,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  PenLine,
  X,
  GraduationCap,
  ExternalLink,
  LogOut,
  Pause,
  BarChart3,
  MessageCircle,
  Info,
  Users,
  Settings,
  Languages,
  FolderKanban,
} from 'lucide-react';

type Skill = {
  id: string;
  title: string;
  area: string;
  icon: any;
  desc: string;
  time: string;
  task: string;
  prompt: string;
  sample?: string;
  options?: string[];
  answer?: number;
};
type Result = {
  score: number;
  feedback: string;
  strengths?: string[];
  improvements?: string[];
};
const skills: Skill[] = [
  {
    id: 'read-select',
    title: 'Read and Select',
    area: 'Reading',
    icon: BookOpen,
    desc: 'Recognise real English words quickly and accurately.',
    time: '5 sec / item',
    task: 'Choose the real English word(s).',
    prompt: 'Which of these are real English words?',
    options: [
      'abundant',
      'flinter',
      'resilient',
      'morpicate',
      'coherent',
      'bravish',
    ],
    answer: 0,
  },
  {
    id: 'fill-blanks',
    title: 'Fill in the Blanks',
    area: 'Reading',
    icon: BookOpen,
    desc: 'Use grammar, vocabulary and context to complete sentences.',
    time: '20 sec / item',
    task: 'Complete the sentence with the best word.',
    prompt:
      'Although the proposal was initially ___, the team revised it after receiving feedback.',
    options: ['flawed', 'flaw', 'flawing', 'flawlessly'],
    answer: 0,
  },
  {
    id: 'read-complete',
    title: 'Read and Complete',
    area: 'Reading',
    icon: BookOpen,
    desc: 'Restore missing letters using syntax and meaning.',
    time: '3 min / passage',
    task: 'Type the missing word.',
    prompt:
      'Urban gardens can improve food security while strengthening neighb___ connections. They also provide spaces where residents can exch___ knowledge and cultivate a shared sense of responsib___.',
    sample: 'neighbourhood · exchange · responsibility',
  },
  {
    id: 'interactive-reading',
    title: 'Interactive Reading',
    area: 'Reading',
    icon: BookOpen,
    desc: 'Understand passages, locate evidence and infer the main idea.',
    time: '7–8 min / set',
    task: 'Read, interpret and select the best answer.',
    prompt:
      'Community libraries are changing their role. In addition to lending books, many now provide internet access, language classes and quiet study spaces. These services are especially valuable in areas where households have limited access to digital tools. By adapting to local needs, libraries remain relevant while supporting lifelong learning.',
    options: [
      'Libraries are becoming less useful because people use the internet.',
      'Libraries are expanding services to meet educational and digital needs.',
      'Libraries should stop lending printed books.',
      'Language classes are the only important library service.',
    ],
    answer: 1,
  },
  {
    id: 'listen-type',
    title: 'Listen and Type',
    area: 'Listening',
    icon: Headphones,
    desc: 'Capture spoken English accurately, including small grammatical words.',
    time: '1 min / item',
    task: 'Listen to the sentence, then type exactly what you hear.',
    prompt:
      'The research findings were presented at an international conference last week.',
    sample:
      'The research findings were presented at an international conference last week.',
  },
  {
    id: 'interactive-listening',
    title: 'Interactive Listening',
    area: 'Listening',
    icon: Headphones,
    desc: 'Follow an academic conversation, respond naturally and summarise.',
    time: '7–8 min / set',
    task: 'Listen to a short scenario and answer the comprehension question.',
    prompt:
      'A student meets a lecturer to discuss a group research project. The lecturer suggests narrowing the topic because the original question covers too many countries and time periods.',
    options: [
      'The student should broaden the research question.',
      'The student should narrow the topic to make it manageable.',
      'The student should abandon the project.',
      'The lecturer will complete the research.',
    ],
    answer: 1,
  },
  {
    id: 'write-photo',
    title: 'Write About the Photo',
    area: 'Writing',
    icon: PenLine,
    desc: 'Describe visible details precisely and develop a coherent response.',
    time: '1 min',
    task: 'Write a detailed description based only on the scene.',
    prompt:
      'Imagine a photograph showing three university students collaborating around a laptop in a bright library. One student is taking notes while another points to a chart on the screen.',
  },
  {
    id: 'interactive-writing',
    title: 'Interactive Writing',
    area: 'Writing',
    icon: PenLine,
    desc: 'Develop a clear position, support it and extend your argument.',
    time: '5 min + 3 min',
    task: 'Write a developed response to the prompt.',
    prompt:
      'Some people believe universities should prioritise practical skills, while others argue that theoretical knowledge is equally important. Which view do you support? Explain your reasoning with examples.',
  },
  {
    id: 'speak-photo',
    title: 'Speak About the Photo',
    area: 'Speaking',
    icon: Mic,
    desc: 'Speak fluently and organise a vivid, accurate description.',
    time: '90 sec',
    task: 'Record or type a spoken response.',
    prompt:
      'Describe a scene in which volunteers are planting trees beside a school. Explain what is happening and why the activity may matter to the community.',
  },
  {
    id: 'read-speak',
    title: 'Read, Then Speak',
    area: 'Speaking',
    icon: Mic,
    desc: 'Build a spontaneous, extended response with examples.',
    time: '90 sec',
    task: 'Speak about the topic with a clear beginning, development and conclusion.',
    prompt:
      'Do you think young people learn more from formal education or from practical experience? Explain your opinion and give examples.',
  },
  {
    id: 'interactive-speaking',
    title: 'Interactive Speaking',
    area: 'Speaking',
    icon: Mic,
    desc: 'Respond naturally to follow-up questions in a simulated conversation.',
    time: '35 sec / response',
    task: 'Answer as if speaking with an interviewer.',
    prompt:
      'Your class is planning a community project. What problem would you choose to address, and why?',
  },
  {
    id: 'writing-sample',
    title: 'Writing Sample',
    area: 'Writing',
    icon: PenLine,
    desc: 'Produce a sustained, organised academic response.',
    time: '5 min',
    task: 'Write a complete response with examples.',
    prompt:
      'Describe a skill you learned outside the classroom. How has it influenced the way you approach challenges?',
  },
  {
    id: 'speaking-sample',
    title: 'Speaking Sample',
    area: 'Speaking',
    icon: Mic,
    desc: 'Deliver a clear extended response suitable for an academic audience.',
    time: '3 min',
    task: 'Speak at length, developing your ideas with examples.',
    prompt:
      'Talk about a person who has positively influenced your education. What did you learn from this person, and how have you applied it?',
  },
];
const resources = [
  {
    name: 'DET Official Handbook',
    kind: 'DET · official guide',
    detail: 'Official explanations of question types, timing, scoring and preparation strategies.',
    url: 'https://englishtest-static.duolingo.com/media/resources/GPN%20The%20DET%20Handbook.pdf',
  },
  {
    name: 'DET Official Sample Questions',
    kind: 'DET · official practice',
    detail: 'Official sample questions and practice material for familiarising yourself with DET task formats.',
    url: 'https://englishtest-static.duolingo.com/media/resources/GPN%20DET%20Sample%20Questions%20-%20Full.pdf',
  },
  {
    name: 'DET Official Practice Test',
    kind: 'DET · official practice',
    detail: 'Take the free adaptive practice test and receive an estimated score range.',
    url: 'https://testcenter.zendesk.com/hc/en-us/articles/360011076591-The-Practice-Test-Prepare-to-take-the-Duolingo-English-Test-and-estimate-your-score',
  },
  {
    name: 'DET Official Test Structure and Question Types',
    kind: 'DET · official guide',
    detail: 'Review the current test stages, question families and adaptive format.',
    url: 'https://testcenter.zendesk.com/hc/en-us/articles/39104891663245-Test-Structure',
  },
  {
    name: 'DET Official Scoring Guide',
    kind: 'DET · official scoring',
    detail: 'Understand how different question types and open responses are evaluated.',
    url: 'https://testcenter.zendesk.com/hc/en-us/articles/39104960626189-How-the-Items-Are-Scored',
  },
  {
    name: 'DET Official Readiness and Preparation Hub',
    kind: 'DET · official resource hub',
    detail: 'Start from the test maker’s preparation hub for current readiness information and resources.',
    url: 'https://englishtest.duolingo.com/prepare',
  },
  {
    name: 'Arno Prep Centeraration Platform',
    kind: 'Arno · practice platform',
    detail: 'Explore Arno’s DET practice, mock tests, vocabulary tools and writing and speaking feedback. Some features may require an account or subscription.',
    url: 'https://goarno.io/',
  },
  {
    name: 'Arno Full DET Practice Test Walkthrough',
    kind: 'Arno · YouTube lesson',
    detail: 'Watch Arno work through a full DET practice test and explain strategies across the major question types.',
    url: 'https://www.youtube.com/watch?v=uVu3L63evW0',
    longVideo: true,
  },
  {
    name: 'ISOMO recommended DET video lesson',
    kind: 'YouTube · ISOMO selected lesson',
    detail: 'A recommended DET preparation lesson. After watching, complete the 45-minute independent practice task and submit a screenshot.',
    url: 'https://youtu.be/xu6Zq-K7Uwo?si=pIkH5pvnNeHpcLJf',
    longVideo: true,
  },
  {
    name: 'Teacher Luke · Full DET practice and strategy lessons',
    kind: 'Teacher Luke · YouTube channel',
    detail: 'Explore full-length DET practice tests, answer explanations and skill-specific lessons. Choose a full lesson, then complete the 45-minute independent practice task.',
    url: 'https://www.youtube.com/@teacherluke-det/videos',
  },
  {
    name: 'Teacher Luke · Full DET practice test (2026 format)',
    kind: 'Teacher Luke · long-form YouTube lesson',
    detail: 'Find the full-length 2026-format DET practice test with answers and strategy explanations. This long lesson is followed by 45 minutes of independent practice and screenshot submission.',
    url: 'https://www.youtube.com/results?search_query=Teacher+Luke+Full+Duolingo+English+Test+November+2026+Format',
    longVideo: true,
  },
  {
    name: 'Arno · Full-length DET walkthroughs and tutorials',
    kind: 'Arno · YouTube channel',
    detail: 'Explore DET question-type walkthroughs, mock-test explanations and preparation strategies from Arno.',
    url: 'https://www.youtube.com/@ArnoLearning/videos',
  },
  {
    name: 'Arno: All DET Question Types Explained',
    kind: 'Arno · YouTube lesson',
    detail: 'A guided overview of the DET question types and how they fit into the test.',
    url: 'https://www.youtube.com/watch?v=70k6WSDuidU',
  },
  {
    name: 'Quill Full Activity Library',
    kind: 'Quill · free practice library',
    detail: 'Browse Quill’s literacy activities for grammar, sentence construction, proofreading, reading and evidence-based writing.',
    url: 'https://www.quill.org/',
  },
  {
    name: 'Quill Grammar',
    kind: 'Quill · grammar',
    detail: 'Practise grammar and mechanics, including punctuation, sentence structure and usage.',
    url: 'https://www.quill.org/grammar',
  },
  {
    name: 'Quill Proofreader',
    kind: 'Quill · editing',
    detail: 'Edit passages and practise identifying grammatical and mechanical errors.',
    url: 'https://www.quill.org/proofreader',
  },
  {
    name: 'Quill Reading for Evidence',
    kind: 'Quill · reading and writing',
    detail: 'Read nonfiction texts, support claims with textual evidence and revise written explanations.',
    url: 'https://www.quill.org/reading-for-evidence',
  },
  {
    name: 'Quill Connect',
    kind: 'Quill · sentence construction',
    detail: 'Combine ideas into more precise, varied and complex sentences.',
    url: 'https://www.quill.org/connect',
  },
  {
    name: 'Quill Teacher and Student Activity Guide',
    kind: 'Quill · resource directory',
    detail: 'Learn about Quill’s free literacy tools, activity types and classroom use.',
    url: 'https://www.quill.org/faq',
  },
  {
    name: 'YouTube: Arno Prep Centeraration Videos',
    kind: 'YouTube · Arno',
    detail: 'Use this Arno practice walkthrough as a starting point, then explore related DET lessons and question-type tutorials.',
    url: 'https://www.youtube.com/watch?v=uVu3L63evW0',
  },
  {
    name: 'YouTube: Official Duolingo English Test Channel',
    kind: 'YouTube · official DET',
    detail: 'Browse official DET walkthroughs, announcements and preparation videos.',
    url: 'https://www.youtube.com/@DuolingoEnglishTest/videos',
  },
  {
    name: 'YouTube: DET Question-Type Tutorials',
    kind: 'YouTube · DET practice',
    detail: 'Find demonstrations and practice lessons for each DET question type. Check upload dates against the current test format.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+current+question+types+tutorial',
  },
  {
    name: 'YouTube: DET Speaking and Writing Practice',
    kind: 'YouTube · productive skills',
    detail: 'Explore sample responses, timed speaking drills, writing demonstrations and feedback lessons.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+speaking+writing+practice+sample+answers',
  },
  {
    name: 'YouTube: Academic Listening and Reading',
    kind: 'YouTube · receptive skills',
    detail: 'Build listening comprehension, note-taking, inference and academic reading skills.',
    url: 'https://www.youtube.com/results?search_query=advanced+academic+English+listening+reading+comprehension+practice',
  },
  {
    name: 'College Board SAT Reading and Writing',
    kind: 'College Board · academic skills',
    detail: 'Practise information and ideas, craft and structure, expression of ideas and Standard English conventions. These are transferable English skills, not DET questions.',
    url: 'https://satsuite.collegeboard.org/sat/whats-on-the-test/reading-writing',
  },
  {
    name: 'College Board Student Question Bank',
    kind: 'College Board · official practice',
    detail: 'Access thousands of official SAT Suite questions and filter Reading and Writing practice by domain, skill and difficulty.',
    url: 'https://satsuite.collegeboard.org/practice/student-question-bank',
  },
  {
    name: 'College Board Reading and Writing Question Bank',
    kind: 'College Board · reading and writing',
    detail: 'Practise evidence, inference, central ideas, vocabulary in context, text structure, transitions and grammar conventions.',
    url: 'https://satsuite.collegeboard.org/practice/student-question-bank/reading-writing',
  },
  {
    name: 'College Board Bluebook Practice Tests',
    kind: 'College Board · mock tests',
    detail: 'Use official digital SAT practice tests to build stamina, test-interface familiarity and timed reading skills.',
    url: 'https://satsuite.collegeboard.org/practice/practice-tests/bluebook',
  },
  {
    name: 'College Board SAT Practice and Preparation',
    kind: 'College Board · resource hub',
    detail: 'Find study plans, practice tests, question banks, targeted practice and educator resources.',
    url: 'https://satsuite.collegeboard.org/practice',
  },
  {
    name: 'Khan Academy Official SAT Reading and Writing',
    kind: 'College Board partner · free lessons',
    detail: 'Use the College Board partnership course for structured reading, vocabulary, grammar and writing practice.',
    url: 'https://www.khanacademy.org/sat-reading-and-writing',
  },
  {
    name: 'College Board Question of the Day',
    kind: 'College Board · daily practice',
    detail: 'Complete a short official Reading and Writing question to build a consistent practice habit.',
    url: 'https://qotd.collegeboard.org/',
  },
  {
    name: 'Official DET practice and readiness',
    kind: 'Official guide',
    detail: 'Understand the current test format, rules and question types.',
    url: 'https://englishtest.duolingo.com/prepare',
  },
  {
    name: 'DET 2026 Scoring Guide for Teachers',
    kind: 'Teacher resource',
    detail: 'Official scoring criteria, task formats and sample responses.',
    url: 'https://englishtest-static.duolingo.com/media/resources/DET_Scoring%20Guide%20for%20Teachers%20%282026%29.pdf',
  },
  {
    name: 'Official DET 2025 test walkthrough',
    kind: 'YouTube · official',
    detail: 'Watch the official Duolingo English Test walkthrough covering the current test experience and task types.',
    url: 'https://www.youtube.com/watch?v=VttOg1fbsa8',
  },
  {
    name: 'DET complete course: all question types and full practice',
    kind: 'YouTube · full course',
    detail: 'A long-form course covering the task families, strategies and a full practice test. Compare advice with current official guidance.',
    url: 'https://www.youtube.com/watch?v=v5SsL7Oqxrg',
  },
  {
    name: 'Official Duolingo English Test video library',
    kind: 'YouTube · official channel',
    detail: 'Find official walkthroughs, announcements and preparation videos from the test maker.',
    url: 'https://www.youtube.com/@DuolingoEnglishTest/videos',
  },
  {
    name: 'Read and Select: advanced vocabulary practice',
    kind: 'YouTube · reading',
    detail: 'Practise recognising real English words, spelling patterns and advanced vocabulary under time pressure.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Read+and+Select+advanced+practice',
  },
  {
    name: 'Fill in the Blanks: grammar and context',
    kind: 'YouTube · reading',
    detail: 'Learn to use sentence structure, collocations, word forms and context to complete missing words.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Fill+in+the+Blanks+lesson+practice',
  },
  {
    name: 'Read and Complete: C-test strategies',
    kind: 'YouTube · reading',
    detail: 'Build accuracy with word endings, prefixes, suffixes, grammar and context clues.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Read+and+Complete+C-test+practice',
  },
  {
    name: 'Interactive Reading: complete question-set walkthrough',
    kind: 'YouTube · reading',
    detail: 'Practise identifying main ideas, selecting evidence, completing summaries and understanding implications.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Interactive+Reading+new+format+practice',
  },
  {
    name: 'Listen and Type: dictation accuracy drills',
    kind: 'YouTube · listening',
    detail: 'Train careful listening for articles, prepositions, verb endings, plurals and sentence punctuation.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Listen+and+Type+dictation+practice',
  },
  {
    name: 'Interactive Listening: conversation and summary practice',
    kind: 'YouTube · listening',
    detail: 'Follow a conversation, track speaker intentions, complete responses and summarise key information.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Interactive+Listening+new+format+practice',
  },
  {
    name: 'Listening practice with British, American and international accents',
    kind: 'YouTube · listening',
    detail: 'Develop comprehension across different speaking speeds, accents and natural connected speech.',
    url: 'https://www.youtube.com/results?search_query=English+listening+practice+different+accents+British+American+advanced',
  },
  {
    name: 'Write About the Photo: high-scoring descriptions',
    kind: 'YouTube · writing',
    detail: 'Practise precise observation, specific vocabulary, sentence variety and coherent photo descriptions.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Write+About+the+Photo+practice+145+160',
  },
  {
    name: 'Interactive Writing: plan, develop and extend',
    kind: 'YouTube · writing',
    detail: 'Learn to answer the first prompt clearly and develop the follow-up with relevant detail and examples.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Interactive+Writing+new+format+practice',
  },
  {
    name: 'Writing Sample: extended academic responses',
    kind: 'YouTube · writing',
    detail: 'Build a clear position, logical paragraphs, relevant examples, accurate grammar and a strong conclusion.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Writing+Sample+high+score+examples',
  },
  {
    name: 'Speak About the Photo: fluent visual descriptions',
    kind: 'YouTube · speaking',
    detail: 'Practise describing people, places, actions and relationships with detail and natural fluency.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Speak+About+the+Photo+practice',
  },
  {
    name: 'Read, Then Speak: organise an extended response',
    kind: 'YouTube · speaking',
    detail: 'Turn a written prompt into a structured spoken answer with a clear point, support and examples.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Read+Then+Speak+practice',
  },
  {
    name: 'Interactive Speaking: follow-up response drills',
    kind: 'YouTube · speaking',
    detail: 'Practise responding directly, extending ideas and maintaining coherence across follow-up questions.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Interactive+Speaking+practice+new+format',
  },
  {
    name: 'Speaking Sample: extended responses and delivery',
    kind: 'YouTube · speaking',
    detail: 'Improve response organisation, pronunciation, pace, clarity and the development of examples.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+Speaking+Sample+high+score+examples',
  },
  {
    name: 'Advanced vocabulary for 145–160 performance',
    kind: 'YouTube · vocabulary',
    detail: 'Build precise academic and general vocabulary through meaning, collocations and use in context.',
    url: 'https://www.youtube.com/results?search_query=advanced+English+vocabulary+for+Duolingo+English+Test+145+160',
  },
  {
    name: 'Academic grammar and complex sentence control',
    kind: 'YouTube · grammar',
    detail: 'Review clauses, agreement, tense consistency, articles, prepositions and sentence variety.',
    url: 'https://www.youtube.com/results?search_query=advanced+English+grammar+for+Duolingo+English+Test',
  },
  {
    name: 'Pronunciation, stress and connected speech',
    kind: 'YouTube · pronunciation',
    detail: 'Practise word stress, sentence stress, intonation and clear connected speech.',
    url: 'https://www.youtube.com/results?search_query=English+pronunciation+stress+intonation+connected+speech+advanced',
  },
  {
    name: 'Fluency: speak naturally without long pauses',
    kind: 'YouTube · fluency',
    detail: 'Develop idea generation, linking expressions, pacing and confident spontaneous speech.',
    url: 'https://www.youtube.com/results?search_query=English+speaking+fluency+advanced+spontaneous+speaking+practice',
  },
  {
    name: 'Timed DET practice tests and exam simulations',
    kind: 'YouTube · mock tests',
    detail: 'Watch complete practice simulations and practise managing time across mixed question types.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+full+mock+test+2026',
  },
  {
    name: 'DET scoring criteria and response analysis',
    kind: 'YouTube · scoring',
    detail: 'Understand how language proficiency, content, coherence and delivery affect performance.',
    url: 'https://www.youtube.com/results?search_query=Duolingo+English+Test+scoring+criteria+response+analysis',
  },
  {
    name: 'Academic listening: lectures and note-taking',
    kind: 'YouTube · academic English',
    detail: 'Listen for claims, supporting details, examples and transitions in short academic talks.',
    url: 'https://www.youtube.com/results?search_query=academic+English+listening+lecture+note+taking+practice',
  },
  {
    name: 'Critical reading: inference and evidence',
    kind: 'YouTube · academic English',
    detail: 'Practise distinguishing facts from opinions, drawing inferences and locating textual evidence.',
    url: 'https://www.youtube.com/results?search_query=advanced+English+reading+comprehension+inference+evidence',
  },
  {
    name: 'BBC Learning English',
    kind: 'Audio · listening',
    detail: 'Short listening lessons, vocabulary and pronunciation practice.',
    url: 'https://www.bbc.co.uk/learningenglish',
  },
  {
    name: 'VOA Learning English',
    kind: 'Audio · reading',
    detail: 'Accessible news, slow-speed audio and transcripts.',
    url: 'https://learningenglish.voanews.com/',
  },
  {
    name: 'TED-Ed',
    kind: 'Video · critical thinking',
    detail: 'Short educational videos with ideas worth discussing.',
    url: 'https://ed.ted.com/',
  },
  {
    name: 'TED Talks',
    kind: 'Video · speaking',
    detail: 'Listen to structured arguments and practise summarising them.',
    url: 'https://www.ted.com/talks',
  },
  {
    name: 'Project Gutenberg',
    kind: 'Reading',
    detail: 'Free public-domain literature for reading fluency.',
    url: 'https://www.gutenberg.org/',
  },
  {
    name: 'Breaking News English',
    kind: 'Reading · listening',
    detail: 'Levelled news lessons with audio and comprehension activities.',
    url: 'https://breakingnewsenglish.com/',
  },
];

const internalLessons = [
  { id:'det-overview', name:'Understand the DET: format and task families', kind:'DET foundations · in-app lesson', detail:'Learn how the test is organised and how to prepare for its changing task mix.', source:'Source: Duolingo English Test, The DET Handbook and official Test Structure guidance. Official ISOMO Academy identity image from https://www.isomo-rw.com/isomo-academy/ (logo hosted on the official Isomo website). ISOMO summary; consult the test maker for the latest rules.', images:[{src:'https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png',alt:'Official Isomo Academy logo',caption:'The official Isomo Academy identity, connecting DET preparation to the Academy’s academic preparation programme.',credit:'Image: Isomo Academy official website',sourceUrl:'https://www.isomo-rw.com/isomo-academy/',isBrand:true}], sections:[
    { heading:'What the test measures', text:'The Duolingo English Test measures how effectively you use English to understand information and communicate. Tasks sample reading, listening, writing and speaking, including tasks that combine these skills.', bullets:['Read and interpret words, sentences and short texts.','Understand spoken English and accurately capture key information.','Write clear, developed responses for a purpose and audience.','Speak fluently, organise ideas and support them with relevant details.'] },
    { heading:'How to prepare', text:'The test is adaptive: the difficulty of some questions can change in response to your performance. Focus on accurate, independent language use rather than memorising answer patterns.', bullets:['Practise every skill, not only your strongest one.','Use a timer so that planning and responding become efficient.','Read instructions carefully; task requirements differ.','Take the official practice test to familiarise yourself with the experience.'] },
    { heading:'Worked example', text:'A student receives a prompt asking whether online learning is as effective as classroom learning. A strong plan is: (1) answer directly—both can be effective, but classroom learning offers more immediate interaction; (2) explain the reason; (3) give a specific example, such as a laboratory class; and (4) acknowledge that online learning offers flexibility. This demonstrates a clear position, development and balance.'},
    { heading:'ISOMO study task', text:'Write a short weekly plan with one reading, one listening, one writing and one speaking activity. Record what you found difficult and repeat the weakest task type.'}
  ]},
  { id:'read-select', name:'Read and Select: vocabulary precision', kind:'Reading · vocabulary lesson', detail:'Build fast recognition of correctly spelled, real English words.', source:'Source: Duolingo English Test official sample-question materials and public DET preparation guidance. Explanations and exercises written by ISOMO.', sections:[
    { heading:'The skill', text:'You must distinguish genuine English words from plausible-looking invented forms. Strong vocabulary knowledge includes spelling, word families, collocations and meaning—not simply guessing from appearance.'},
    { heading:'A reliable method', bullets:['Check whether the spelling matches a word you know.','Recall the word’s meaning and how it is used in a sentence.','Watch for familiar prefixes and suffixes, but do not assume every plausible combination is a word.','Do not select a word merely because it resembles another word.']},
    { heading:'Practice set', text:'Select the real words: meticulous · drandish · eloquent · plimsy · resilient · frastive. ISOMO answer key: meticulous, eloquent and resilient. “Drandish”, “plimsy” and “frastive” are invented for this exercise.'},
    { heading:'Worked example', text:'Word: “meticulous”. Meaning: extremely careful about details. Context: “The researcher kept meticulous records of every interview.” Why it fits: the sentence describes careful, detailed record-keeping. Contrast: “The researcher kept meticulous records” is natural; “meticulous water” is not a normal collocation.'},
    { heading:'Build retention', text:'Keep a vocabulary notebook with the word, a plain-English definition, one original sentence, a synonym and the date for review. Revisit new words after one day, three days and one week.'}
  ]},
  { id:'fill-blanks', name:'Fill in the Blanks: grammar and context', kind:'Reading · grammar lesson', detail:'Use sentence meaning, grammar and word form to complete missing words.', source:'Source: DET official task descriptions and public sample materials. ISOMO-authored teaching notes and practice examples.', sections:[
    { heading:'Read around the gap', text:'Read the whole sentence before choosing. Nearby words often reveal the required meaning, part of speech, tense, number or grammatical pattern.'},
    { heading:'Three checks', bullets:['Meaning: does the word make sense in the sentence?','Grammar: does it agree with the subject and surrounding words?','Form: is a noun, verb, adjective or adverb required?']},
    { heading:'Worked example', text:'“The findings were ___ with the original hypothesis.” The best answer is “consistent”: the phrase is “consistent with”, and the sentence requires an adjective.'},
    { heading:'Try it', text:'“The committee postponed its decision until further evidence became ___.” Choose: available / availability / availably. Answer: available. It follows “became” as a subject complement.'}
  ]},
  { id:'read-complete', name:'Read and Complete: reconstructing words', kind:'Reading · spelling lesson', detail:'Use context and spelling patterns to complete partially displayed words.', source:'Source: Duolingo English Test public task descriptions and sample materials. ISOMO-authored examples.', sections:[
    { heading:'Work from meaning to spelling', text:'Read the complete sentence first. Predict the word from context, then check its spelling and grammar against the letters already visible.'},
    { heading:'Example', text:'“Effective communication depends on careful listen___ and thoughtful responses.” The missing word is “listening”. The phrase “careful listening” requires a noun/gerund.'},
    { heading:'Worked example', text:'Sentence: “The district introduced a new system to improve the reliab___ of its water supply.” The missing word is “reliability”. The clue is “the”, which requires a noun; “reliable” is an adjective and does not fit this position.'},
    { heading:'Useful habits', bullets:['Identify the part of speech before typing.','Check common suffixes such as -tion, -ment, -ing and -ity.','Reread the completed sentence for meaning and grammar.','Avoid adding letters that are not supported by the word pattern.']}
  ]},
  { id:'listening', name:'Listening: detail, purpose and inference', kind:'Listening · comprehension lesson', detail:'Practise understanding spoken information, speaker intention and key details.', source:'Source: DET official task descriptions; BBC Learning English and VOA Learning English listening-skills guidance. ISOMO synthesis; no third-party lesson text reproduced.', sections:[
    { heading:'Listen with a purpose', text:'Before listening, identify what information the task may require. During listening, follow the main idea, speaker attitude, sequence and supporting details.'},
    { heading:'Three listening passes', bullets:['First: identify the topic, speakers and overall purpose.','Next: notice names, numbers, contrasts, reasons and examples.','Finally: check whether your answer is directly supported or only guessed.']},
    { heading:'ISOMO listening script', text:'“The library will remain open later during examination week. The change follows requests from students who attend afternoon classes. Staff will monitor attendance before deciding whether to keep the extended hours.”'},
    { heading:'Worked example', text:'Listen for the reason, then separate it from the decision: “The library will remain open later during examination week because afternoon students requested more study time.” Question: Why are the hours changing? Answer: Afternoon students requested more study time. “Staff will monitor attendance” tells us how the library will evaluate the change, not why it began.'},
    { heading:'Check understanding', text:'Question: Why is the library extending its hours? Answer: To accommodate students who attend afternoon classes. What will determine whether the change continues? Answer: Staff monitoring of attendance.'}
  ]},
  { id:'writing', name:'Writing: develop a clear academic response', kind:'Writing · response lesson', detail:'Plan, develop and check a focused response with evidence and examples.', source:'Source: DET official scoring guidance for teachers and public writing-task descriptions. ISOMO-authored framework; not an official scoring rubric.', sections:[
    { heading:'A dependable response structure', bullets:['Opening: answer the prompt directly and state your position.','Development: explain the main reason and show how it supports your position.','Example: include a specific, relevant example rather than a vague claim.','Closing: connect the ideas and, where appropriate, acknowledge a limitation.']},
    { heading:'Example prompt', text:'“Should universities make community service part of the curriculum?” A strong response would take a clear position, explain educational or civic benefits, provide a realistic example and consider workload or accessibility.'},
    { heading:'Worked example', text:'Prompt: “Should universities make community service part of the curriculum?” Model response: “Universities should encourage community service because it connects academic learning with local needs. For example, education students could support reading clubs, while environmental science students could help community groups monitor waste. These activities develop communication and problem-solving skills. However, participation should be flexible so that students with employment or caring responsibilities are not disadvantaged. Overall, well-designed service learning can strengthen both professional development and civic responsibility.” Notice the direct position, explanation, concrete examples and balanced qualification.'},
    { heading:'Revision checklist', bullets:['Does every paragraph answer the prompt?','Are ideas connected with accurate transitions?','Have you used varied sentence structures without sacrificing clarity?','Are grammar, punctuation and word choice accurate?','Have you avoided unsupported statistics and memorised generic phrases?']}
  ]},
  { id:'speaking', name:'Speaking: fluency, structure and development', kind:'Speaking · oral communication lesson', detail:'Organise spoken answers and extend ideas naturally under time pressure.', source:'Source: DET official scoring guidance for teachers and public speaking-task descriptions. ISOMO-authored practice framework.', sections:[
    { heading:'Use a simple speaking arc', bullets:['Answer: respond to the question immediately.','Explain: give the reason behind your view.','Illustrate: add a concrete example or brief experience.','Reflect: explain why the example matters or what follows from it.']},
    { heading:'Practice prompt', text:'“Describe a skill that every university student should develop.” Speak for 60–90 seconds. Give a clear answer, explain its value, use a specific example and finish with a practical implication.'},
    { heading:'Worked example', text:'Prompt: “Describe a skill every university student should develop.” Model spoken response: “I believe every university student should develop critical thinking. It helps learners evaluate information rather than accepting every claim they encounter. For example, when researching an assignment, a student can compare several sources and check whether the evidence supports the conclusion. This skill is useful beyond university because people make decisions about work, health and public issues every day. For that reason, I consider critical thinking essential.” The response answers, explains, illustrates and reflects.'},
    { heading:'Improve delivery', text:'Speak at a natural pace, pronounce word endings clearly and use pauses between ideas. If you make a small mistake, correct it briefly and continue rather than restarting the entire response.'}
  ]},
  { id:'photo-description', name:'Describe a Photo: observe before you interpret', kind:'Speaking and writing · visual description', detail:'Describe visible details accurately and build a coherent picture for the listener.', source:'Photo: “Tree planting in Rwanda” by Germain92, Wikimedia Commons, 26 April 2023, CC BY-SA 4.0. Source page: https://commons.wikimedia.org/wiki/File:Tree_planting_in_Rwanda.jpg. Lesson and model response written by ISOMO.', image:{src:'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Tree_planting_in_Rwanda.jpg/960px-Tree_planting_in_Rwanda.jpg',alt:'Young people in Rwanda crouch together and plant a small tree in the soil.',caption:'Young people planting a tree in Rwanda during an environmental activity.',credit:'Photo by Germain92 · Wikimedia Commons · CC BY-SA 4.0',sourceUrl:'https://commons.wikimedia.org/wiki/File:Tree_planting_in_Rwanda.jpg'}, sections:[
    { heading:'Move from broad to specific', bullets:['Set the scene: identify the setting and overall activity.','Describe people or objects: position, appearance and actions.','Add relationships: explain how visible elements connect.','Conclude carefully: mention atmosphere only when supported by visible evidence.']},
    { heading:'Worked example: describe the Rwanda photograph', text:'“The photograph shows a group of young people taking part in a tree-planting activity in Rwanda. They are crouching close to the ground and working together around a small seedling. One participant appears to be handling the soil while others help position or support the plant. The activity takes place outdoors on a patch of grass and exposed earth. The image suggests cooperation and environmental responsibility. It may be part of a community conservation initiative, although the exact event is not confirmed by the photograph alone.”'},
    { heading:'Why this is effective', text:'The response starts with the main activity, adds visible details, explains how participants are working together and ends with a cautious interpretation. It avoids inventing names, exact location or motives that cannot be confirmed from the image.'},
    { heading:'Practice', text:'Describe the photograph again in 45 seconds. This time, focus on the people’s positions, the seedling, the soil and the outdoor setting. Do not repeat the model word for word.'}
  ]},
  { id:'academic-reading', name:'Academic reading: evidence, inference and argument', kind:'Academic English · reading lesson', detail:'Distinguish a writer’s claim from evidence and reasonable inference.', source:'Source: College Board SAT Reading and Writing skill domains and Quill literacy pedagogy. ISOMO adaptation for transferable English skills; not DET questions.', sections:[
    { heading:'Claim, evidence and inference', text:'A claim is an idea the writer wants readers to accept. Evidence is information used to support it. An inference is a conclusion that follows from the evidence, even if it is not stated word for word.'},
    { heading:'Short passage', text:'“After the town added shaded seating and safer crossings near the market, pedestrian visits increased during the hottest part of the day. Shop owners also reported more lunchtime customers. The study did not examine changes in overall household spending.”'},
    { heading:'Questions', bullets:['What changed after the improvements? Pedestrian visits increased during the hottest part of the day.','What is a reasonable inference? More comfortable walking conditions may encourage market visits.','What cannot be concluded? That total household spending increased; the study did not measure it.']},
    { heading:'Worked example', text:'Claim: “The town’s environmental improvements caused all local businesses to become more profitable.” Evidence: pedestrian visits and lunchtime customers increased after improvements, but total spending was not measured. Evaluation: the evidence supports a possible link with more visits, but it does not prove that all businesses became more profitable. The original claim is too broad.'},
    { heading:'Reading strategy', text:'Return to the passage for evidence. Eliminate options that use absolute language, introduce facts not stated or confuse correlation with proof of causation.'}
  ]},
  { id:'vocabulary-building', name:'Academic vocabulary: learn words in context', kind:'Vocabulary · independent study', detail:'Learn precise words through collocations, word families and original sentences.', source:'Source: BBC Learning English and VOA Learning English public vocabulary-learning resources. ISOMO-authored word set and explanations.', sections:[
    { heading:'High-value vocabulary', text:'Meticulous: very careful and precise. “The researcher kept meticulous records.”\n\nSubstantial: large or important in amount. “The project requires substantial investment.”\n\nFeasible: possible and practical. “The team proposed a feasible solution.”\n\nAmbiguous: having more than one possible meaning. “The instruction was ambiguous.”\n\nResilient: able to recover after difficulty. “The community became more resilient after the floods.”'},
    { heading:'Worked example: choose the precise word', text:'Sentence: “The district’s plan is ___ because it can be completed with the available staff and budget.” Answer: “feasible”. Reason: feasible means possible and practical in the circumstances. “Substantial” means large or important, while “ambiguous” means unclear; neither expresses the intended meaning.'},
    { heading:'Learn actively', bullets:['Write a definition without copying a dictionary entry.','Record common word partners (for example, “substantial evidence”).','Create a sentence about your studies or community.','Review the word later and use it in speaking and writing.']}
  ]}
];

const mockItems = [
  {
    id: 'published-preppass-sample-grammar',
    type: 'Fill in the Blanks',
    area: 'Reading',
    q: 'She ___ to the gym every morning before work. Which choice is correct?',
    opts: ['A going', 'B go', 'C goes', 'D gone'],
    a: 2,
    seconds: 25,
    source: 'Published sample question · PrepPass (free DET practice sample)',
    explanation: "The subject 'she' is third-person singular in the present simple, so the verb takes -s: goes. 'Every morning' signals a regular habit."
  },
  {
    id: 'published-vmapu-sample-vocabulary',
    type: 'Read and Select',
    area: 'Reading',
    q: 'Is this a real English word?',
    opts: ['Yes — quixotic', 'No — it is not a real word'],
    a: [0],
    seconds: 5,
    source: 'Published sample word · VmapU DET practice',
    explanation: "Quixotic is a real adjective meaning exceedingly idealistic or impractical."
  },


  {
    id:'isomo-vocab-precision-01', type:'Read and Select', area:'Reading',
    q:'Select all correctly spelled English words.',
    opts:['accommodate','definately','conscientious','occurence','indispensable','recieve'],
    a:[0,2,4], seconds:30,
    source:'ISOMO original practice · vocabulary accuracy',
    explanation:'Accommodate, conscientious and indispensable are correctly spelled. The other options contain common spelling errors.'
  },
  {
    id:'isomo-vocab-precision-02', type:'Read and Select', area:'Reading',
    q:'Select the real English words.',
    opts:['ubiquitous','perceptive','flinter','candid','obstinate','glarm'],
    a:[0,1,3,4], seconds:30,
    source:'ISOMO original practice · vocabulary accuracy'
  },
  {
    id:'isomo-fill-01', type:'Fill in the Blanks', area:'Reading',
    q:'Despite the limited budget, the team developed a ___ solution that could be implemented immediately.',
    opts:['feasible','feasibility','feasibly','feasiblyness'], a:0, seconds:40,
    source:'ISOMO original practice · context and word form'
  },
  {
    id:'isomo-fill-02', type:'Fill in the Blanks', area:'Reading',
    q:'The report provides ___ evidence that the intervention improved attendance.',
    opts:['compel','compelling','compelled','compulsion'], a:1, seconds:40,
    source:'ISOMO original practice · context and word form'
  },
  {
    id:'isomo-fill-03', type:'Fill in the Blanks', area:'Reading',
    q:'Students are encouraged to evaluate sources ___ before using them in academic writing.',
    opts:['critical','criticism','critically','critic'], a:2, seconds:40,
    source:'ISOMO original practice · grammar and adverbs'
  },
  {
    id:'isomo-readcomplete-01', type:'Read and Complete', area:'Reading',
    q:'Complete the word: The research team collected addit___ data before reaching a conclusion.',
    expected:'additional', seconds:55,
    source:'ISOMO original practice · spelling in context'
  },
  {
    id:'isomo-readcomplete-02', type:'Read and Complete', area:'Reading',
    q:'Complete the word: Public transpor___ can reduce congestion when services are reliable.',
    expected:'transport', seconds:55,
    source:'ISOMO original practice · spelling in context'
  },
  {
    id:'isomo-reading-inference-01', type:'Interactive Reading', area:'Reading',
    q:'A university introduced peer study groups. Students who attended regularly reported greater confidence, although the study did not measure final examination results. Which conclusion is best supported?',
    opts:['Peer groups may improve students’ confidence.','Peer groups guarantee higher examination scores.','Students who did not attend failed their courses.','The university removed individual study.'],
    a:0, seconds:75, source:'ISOMO original practice · inference and evidence'
  },
  {
    id:'isomo-reading-inference-02', type:'Interactive Reading', area:'Reading',
    q:'A farmer tested two irrigation methods on similar plots. The drip-irrigated plot used less water, while crop yields were comparable. What is the most reasonable inference?',
    opts:['Drip irrigation may use water more efficiently.','Drip irrigation always doubles crop yields.','The second plot received no water.','Weather has no effect on farming.'],
    a:0, seconds:75, source:'ISOMO original practice · inference and evidence'
  },
  {
    id:'isomo-reading-inference-03', type:'Interactive Reading', area:'Reading',
    q:'A museum extended its weekend opening hours. Visitor numbers rose, but the museum also introduced free family workshops during the same period. What should a careful reader conclude?',
    opts:['The longer hours alone caused the increase.','The workshops alone caused the increase.','Both changes may have contributed; the evidence does not isolate one cause.','The museum had fewer visitors.'],
    a:2, seconds:75, source:'ISOMO original practice · evaluating evidence'
  },
  {
    id:'isomo-listen-type-01', type:'Listen and Type', area:'Listening',
    q:'Listen carefully and type the sentence exactly as you hear it.',
    audio:'Although the proposal was ambitious, the committee agreed to examine it in greater detail.',
    expected:'although the proposal was ambitious, the committee agreed to examine it in greater detail.',
    seconds:65, source:'ISOMO original practice · sentence transcription'
  },
  {
    id:'isomo-listen-type-02', type:'Listen and Type', area:'Listening',
    q:'Listen carefully and type the sentence exactly as you hear it.',
    audio:'Reliable public information helps communities make informed decisions during emergencies.',
    expected:'reliable public information helps communities make informed decisions during emergencies.',
    seconds:65, source:'ISOMO original practice · sentence transcription'
  },
  {
    id:'isomo-listen-type-03', type:'Listen and Type', area:'Listening',
    q:'Listen carefully and type the sentence exactly as you hear it.',
    audio:'The lecturer emphasised that careful observation is essential to scientific research.',
    expected:'the lecturer emphasised that careful observation is essential to scientific research.',
    seconds:65, source:'ISOMO original practice · sentence transcription'
  },
  {
    id:'isomo-listening-detail-01', type:'Interactive Listening', area:'Listening',
    q:'A student explains that she cannot attend a morning seminar because her bus arrives late. The instructor suggests watching the recorded session and submitting questions before Friday. What does the instructor recommend?',
    opts:['Skip the seminar without following up.','Watch the recording and send questions before Friday.','Ask to cancel the course.','Attend a different university.'],
    a:1, seconds:75, source:'ISOMO original practice · listening for action and detail'
  },
  {
    id:'isomo-listening-purpose-02', type:'Interactive Listening', area:'Listening',
    q:'A speaker says: “We planned to hold the event outdoors, but the weather forecast predicts heavy rain. The community hall is available, so we will move the programme there and keep the original start time.” What is the main purpose of the announcement?',
    opts:['To cancel the event.','To announce a change of venue while keeping the schedule.','To postpone the event until next month.','To ask participants to bring outdoor equipment.'],
    a:1, seconds:75, source:'ISOMO original practice · main idea and purpose'
  },
  {
    id:'isomo-writing-01', type:'Writing Sample', area:'Writing',
    q:'Some people believe that universities should prioritise practical skills, while others value theoretical knowledge. Discuss both perspectives and explain your position.',
    seconds:210, open:true, source:'ISOMO original practice · extended academic writing'
  },
  {
    id:'isomo-writing-02', type:'Interactive Writing', area:'Writing',
    q:'Describe one change that could improve public transport in your community. Explain why it is needed, who would benefit and one challenge that decision-makers should consider.',
    seconds:210, open:true, source:'ISOMO original practice · problem and solution'
  },
  {
    id:'isomo-speaking-01', type:'Speaking Sample', area:'Speaking',
    q:'Describe a time when you had to learn something difficult. What strategy helped you, and what would you do differently next time?',
    seconds:150, open:true, source:'ISOMO original practice · personal experience and reflection'
  },
  {
    id:'isomo-speaking-02', type:'Read, Then Speak', area:'Speaking',
    q:'“Technology makes education more accessible, but it cannot replace human interaction.” Do you agree or disagree? Explain your position with examples.',
    seconds:150, open:true, source:'ISOMO original practice · argument and support'
  },
  {
    id:'isomo-photo-speaking-01', type:'Speak About the Photo', area:'Speaking',
    q:'Imagine a photograph showing volunteers planting young trees along a riverbank. Describe the people, their actions, the setting and the possible purpose of the activity.',
    seconds:120, open:true, source:'ISOMO original practice · structured visual description'
  },
  {
    type: 'Read and Select',
    area: 'Reading',
    q: 'Select the real English word.',
    opts: ['meticulous', 'drandish', 'eloquent', 'plimsy'],
    a: [0, 2],
    seconds: 25,
  },
  {
    type: 'Fill in the Blanks',
    area: 'Reading',
    q: 'The findings were ___ with the original hypothesis.',
    opts: ['consistent', 'consistency', 'consistently', 'consisting'],
    a: 0,
    seconds: 45,
  },
  {
    type: 'Listen and Type',
    area: 'Listening',
    q: 'Listen and type the sentence.',
    audio:
      'A thoughtful response considers evidence from more than one perspective.',
    seconds: 60,
  },
  {
    type: 'Interactive Reading',
    area: 'Reading',
    q: 'A city introduced protected cycling lanes. After one year, bicycle use increased and local shops reported more visitors. What is the best supported conclusion?',
    opts: [
      'Cycling lanes may benefit mobility and local commerce.',
      'All residents stopped using cars.',
      'The city reduced the number of shops.',
      'Cycling is the only form of transport.',
    ],
    a: 0,
    seconds: 90,
  },
  {
    type: 'Write About the Photo',
    area: 'Writing',
    q: 'Describe a busy outdoor market where vendors arrange fresh produce and customers compare prices.',
    seconds: 150,
    open: true,
  },
  {
    type: 'Interactive Listening',
    area: 'Listening',
    q: 'A student says the group presentation is too long. The tutor suggests removing repeated examples and keeping the strongest evidence. What should the group do?',
    opts: [
      'Add more examples.',
      'Remove repetition and prioritise strong evidence.',
      'Cancel the presentation.',
      'Speak more slowly without editing.',
    ],
    a: 1,
    seconds: 90,
  },
  {
    type: 'Read and Complete',
    area: 'Reading',
    q: 'Complete the missing word: Effective communication depends on careful listen___ and thoughtful responses.',
    expected: 'listening',
    seconds: 90,
  },
  {
    type: 'Interactive Speaking',
    area: 'Speaking',
    q: 'What makes a team work effectively when members disagree?',
    seconds: 120,
    open: true,
  },
  {
    type: 'Interactive Writing',
    area: 'Writing',
    q: 'Should schools require students to complete community service? Present a position and support it with reasons.',
    seconds: 210,
    open: true,
  },
  {
    type: 'Listen and Type',
    area: 'Listening',
    q: 'Listen and type the sentence.',
    audio:
      'The committee postponed its decision until further evidence became available.',
    seconds: 60,
  },
  {
    type: 'Speak About the Photo',
    area: 'Speaking',
    q: 'Describe a group of learners discussing a map during an outdoor field activity.',
    seconds: 120,
    open: true,
  },
  {
    type: 'Fill in the Blanks',
    area: 'Reading',
    q: 'The speaker offered a ___ explanation that addressed the audience’s concerns.',
    opts: ['comprehensive', 'comprehend', 'comprehension', 'comprehensively'],
    a: 0,
    seconds: 45,
  },
  {
    type: 'Read, Then Speak',
    area: 'Speaking',
    q: 'Is curiosity more important than intelligence in learning? Explain your view with examples.',
    seconds: 150,
    open: true,
  },
  {
    type: 'Interactive Reading',
    area: 'Reading',
    q: 'Researchers found that students who explained ideas to peers remembered concepts longer. What does this suggest?',
    opts: [
      'Teaching others can reinforce learning.',
      'Group work always replaces reading.',
      'Memory cannot be improved.',
      'Only advanced students benefit.',
    ],
    a: 0,
    seconds: 90,
  },
  {
    type: 'Writing Sample',
    area: 'Writing',
    q: 'Describe a challenge in your community and propose a realistic solution.',
    seconds: 210,
    open: true,
  },
  {
    type: 'Interactive Speaking',
    area: 'Speaking',
    q: 'How would you persuade classmates to participate in a new school initiative?',
    seconds: 120,
    open: true,
  },
  {
    type: 'Listen and Type',
    area: 'Listening',
    q: 'Listen and type the sentence.',
    audio:
      'Students benefit when feedback is specific, timely, and actionable.',
    seconds: 60,
  },
  {
    type: 'Speaking Sample',
    area: 'Speaking',
    q: 'Describe an experience that changed how you understand leadership.',
    seconds: 180,
    open: true,
  },
];
const bankTopics = [
  "urban transport and public space",
  "community libraries and digital access",
  "renewable energy in rural communities",
  "biodiversity and conservation",
  "public health communication",
  "financial literacy for young adults",
  "agricultural innovation and food security",
  "water conservation and sanitation",
  "artificial intelligence in education",
  "language learning and memory",
  "ethical leadership in organisations",
  "inclusive design in public services",
  "climate adaptation in African cities",
  "entrepreneurship and local markets",
  "scientific research and evidence",
  "teamwork in multicultural settings",
  "the value of public parks",
  "media literacy and misinformation",
  "vocational education and employment",
  "historic preservation and tourism",
  "ocean pollution and coastal livelihoods",
  "mental health awareness at school",
  "the role of museums in society",
  "remote work and collaboration",
  "the impact of sleep on learning",
  "public transport affordability",
  "responsible use of social media",
  "the importance of early childhood reading",
  "community-based tourism",
  "the economics of recycling",
  "urban farming and nutrition",
  "disaster preparedness and resilience",
  "the future of electric mobility",
  "language diversity and identity",
  "open educational resources",
  "water harvesting in dry seasons",
  "the role of debate in critical thinking",
  "digital privacy and personal data",
  "the benefits of physical activity",
  "women in science and technology",
  "local manufacturing and supply chains",
  "the history of public health",
  "wildlife corridors and land use",
  "sustainable building materials",
  "the value of volunteering",
  "accessibility in higher education",
  "the psychology of motivation",
  "research ethics and consent",
  "community radio and civic information",
  "the relationship between art and science"
];
const expandedMockBank = Array.from({ length: 200 }, (_, i) => {
  const topic = bankTopics[i % bankTopics.length];
  const difficulty = 1 + (Math.floor(i / 40) % 5);
  const variant = Math.floor(i / 50);
  if (variant === 0) {
    return {
      id: 'bank-reading-' + i,
      type: 'Interactive Reading',
      area: 'Reading',
      difficulty,
      q: 'A short research summary examines ' + topic + '. Which conclusion is most reasonable?',
      opts: [
        'The topic can be understood by considering evidence, context and possible trade-offs.',
        'The topic has no relationship to people or communities.',
        'One example proves that every situation has the same outcome.',
        'Further evidence is never useful when discussing this topic.',
      ],
      a: 0,
      seconds: 75,
    };
  }
  if (variant === 1) {
    const audio = 'Researchers examining ' + topic + ' emphasised the importance of reliable evidence, careful planning, and cooperation among local communities.';
    return {
      id: 'bank-listening-' + i,
      type: 'Listen and Type',
      area: 'Listening',
      difficulty,
      q: 'Listen carefully and type the sentence exactly as you hear it.',
      audio,
      expected: audio.toLowerCase(),
      seconds: 75,
    };
  }
  if (variant === 2) {
    return {
      id: 'bank-writing-' + i,
      type: 'Writing Sample',
      area: 'Writing',
      difficulty,
      q: 'Explain why ' + topic + ' matters. Develop a clear position, support it with a relevant example, and consider one possible limitation or alternative perspective.',
      open: true,
      seconds: 150,
    };
  }
  return {
    id: 'bank-speaking-' + i,
    type: 'Speaking Sample',
    area: 'Speaking',
    difficulty,
    q: 'Speak about ' + topic + '. Explain the issue, give a specific example, and describe what you think should happen next.',
    open: true,
    seconds: 120,
  };
});
const allMockItems = [...mockItems, ...expandedMockBank];

const targetScore = 145;
const initialProgress: Record<string, number> = {};
function estimateObjective(answer: string, item: any) {
  if (item.a instanceof Array) {
    const chosen = answer.split(',').map(Number);
    return chosen.length === item.a.length &&
      chosen.every((n: number) => item.a.includes(n))
      ? 100
      : Math.max(
          0,
          100 -
            Math.abs(chosen.length - item.a.length) * 20 -
            chosen.filter((n: number) => !item.a.includes(n)).length * 35
        );
  }
  if (typeof item.a === 'number') return Number(answer) === item.a ? 100 : 0;
  return answer.trim().toLowerCase() === item.expected ? 100 : 0;
}

function downloadPracticePdf(title: string, report: any) {
  const safe = (value: any) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch] || ch));
  const rows = (report.items || []).map((item: any, index: number) => '<tr><td>'+(index+1)+'</td><td>'+safe(item.type)+'</td><td>'+safe(item.area)+'</td><td>'+safe(item.score)+' / 100</td><td>'+safe(item.difficulty || '—')+'</td></tr>').join('');
  const skills = ['reading','listening','writing','speaking'].filter(k => report[k] != null).map(k => '<div class="metric"><span>'+k.toUpperCase()+'</span><b>'+safe(report[k])+' / 160</b></div>').join('');
  const overall = report.overall != null ? '<div class="overall"><small>OVERALL PRACTICE ESTIMATE</small><strong>'+safe(report.overall)+'</strong><span>/ 160</span></div>' : '<div class="overall"><small>SKILL PRACTICE SCORE</small><strong>'+safe(report.score)+'</strong><span>/ 100</span></div>';
  const feedback = [report.feedback, ...(report.strengths || []), ...(report.improvements || [])].filter(Boolean).map(safe).join('<br/>');
  const html = '<!doctype html><html><head><meta charset="utf-8"><title>'+safe(title)+'</title><style>body{font:14px Arial,sans-serif;color:#183b3a;margin:36px}header{border-bottom:4px solid #e7a93b;padding-bottom:14px}h1{margin:0;color:#087d78;font-size:25px}header p{color:#667;margin:6px 0}.overall{background:#edf7f4;padding:18px;margin:22px 0;border-radius:10px}.overall strong{font-size:34px;margin:0 8px}.overall small{display:block;font-weight:bold;letter-spacing:1px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.metric{background:#f4f7f6;padding:12px;border-radius:8px}.metric span{display:block;font-size:11px;color:#667}.metric b{font-size:18px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{text-align:left;padding:9px;border-bottom:1px solid #ddd}th{background:#087d78;color:white}.feedback{margin-top:22px;line-height:1.6}.disclaimer{margin-top:26px;color:#687;font-size:11px;border-top:1px solid #ddd;padding-top:12px}@media print{body{margin:18mm}button{display:none}}</style></head><body><header><h1>ISOMO ACADEMY · PREP CENTER</h1><p>'+safe(title)+' · '+safe(new Date(report.date || Date.now()).toLocaleString())+'</p></header>'+overall+(skills ? '<div class="metrics">'+skills+'</div>' : '')+(rows ? '<h2>Question-by-question performance</h2><table><thead><tr><th>#</th><th>Question type</th><th>Skill area</th><th>Score</th><th>Level</th></tr></thead><tbody>'+rows+'</tbody></table>' : '')+(feedback ? '<div class="feedback"><h2>Feedback</h2>'+feedback+'</div>' : '')+'<p class="disclaimer">This is an ISOMO practice diagnostic, not an official Duolingo English Test score report. Practice estimates are not certified DET scores.</p><script>window.onload=()=>{window.print()}</script></body></html>';
  const win = window.open('', '_blank');
  if (!win) { alert('Please allow pop-ups to create your PDF report, then choose Save as PDF in the print window.'); return; }
  win.document.open(); win.document.write(html); win.document.close();
}

function App() {
  const [tab, setTab] = useState('Home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exitPromptOpen, setExitPromptOpen] = useState(false);
  const exitPromptOpenRef = useRef(false);
  const backTabRef = useRef(tab);
  backTabRef.current = tab;
  exitPromptOpenRef.current = exitPromptOpen;
  const allowExitRef = useRef(false);
  const pageHistoryRef = useRef<string[]>([]);
  const currentTabRef = useRef(tab);
  const skipBackTrackingRef = useRef(false);
  useEffect(() => {
    if (skipBackTrackingRef.current) {
      skipBackTrackingRef.current = false;
      currentTabRef.current = tab;
      return;
    }
    if (currentTabRef.current !== tab) {
      pageHistoryRef.current = [...pageHistoryRef.current, currentTabRef.current];
      currentTabRef.current = tab;
    }
  }, [tab]);
  const [progress, setProgress] = useState<Record<string, any>>({});
  const priorMarks = (progress._prior_skill_marks || {}) as Record<string, number | ''>;
  const skillAreas = ['Reading', 'Writing', 'Listening', 'Speaking', 'Literacy', 'Comprehension', 'Conversation', 'Production'];
  const detIndividualValues = ['Reading','Writing','Listening','Speaking'].map(key => Number(priorMarks[key] ?? 0));
  const detOverallCalculated = detIndividualValues.every(value => value >= 10 && value <= 160)
    ? Math.max(10, Math.min(160, Math.round((detIndividualValues.reduce((sum,value)=>sum+value,0)/4)/5)*5))
    : null;
  const skillEvidence: Record<string, string[]> = {
    Reading: ['Reading', 'Literacy', 'Comprehension'],
    Listening: ['Listening', 'Comprehension', 'Conversation'],
    Writing: ['Writing', 'Literacy', 'Production'],
    Speaking: ['Speaking', 'Conversation', 'Production'],
  };
  const adaptiveAreas = ['Reading', 'Listening', 'Writing', 'Speaking'].map(area => {
    const priorScores = (skillEvidence[area] || [area]).map(key => Number(priorMarks[key] || 0)).filter(v => v >= 10);
    const priorPct = priorScores.length ? priorScores.reduce((n,v)=>n+((v-10)/150)*100,0)/priorScores.length : null;
    const related = skills.filter(s => s.area === area).map(s => Number(progress[s.id] || 0)).filter(v => v > 0);
    const practice = related.length ? related.reduce((n,v)=>n+v,0)/related.length : 0;
    const indicators = [priorPct, ...(related.length ? [practice] : [])].filter((v): v is number => v !== null);
    const score = indicators.length ? indicators.reduce((n,v)=>n+v,0)/indicators.length : null;
    return { area, prior: priorScores.length ? Math.round(priorScores.reduce((n,v)=>n+v,0)/priorScores.length) : 0, practice, score, evidence: indicators.length };
  }).sort((x,y) => (x.score ?? 101) - (y.score ?? 101));
  const weakestArea = adaptiveAreas.find(x => x.evidence > 0);
  const savePriorMark = (area: string, raw: string) => {
    const numeric = Number(raw);
    if (raw !== '' && (!Number.isFinite(numeric) || numeric > 160)) {
      setNotice('DET skill marks cannot exceed 160.');
      return;
    }
    const value = raw === '' ? '' : numeric;
    setProgress(current => ({ ...current, _prior_skill_marks: { ...(current._prior_skill_marks || {}), [area]: value } }));
  };
  const saveSatPreviousScores = async (scores: { readingWriting: number | ''; math: number | '' }) => {
    const next = { ...progress, _sat_previous_scores: scores };
    setProgress(next);
    try {
      await api.post('/api/progress', { progress: next });
      setNotice('Your previous SAT scores have been saved.');
    } catch (error) {
      setNotice('Your SAT scores are saved on this device, but cloud synchronisation failed.');
      throw error;
    }
  };
  const persistPriorMarks = () => {
    api.post('/api/progress', { progress }).then(() => setNotice('Your official DET subscores have been saved and will guide your personalised study priorities.')).catch(() => setNotice('Your marks are saved on this device, but cloud synchronisation failed. Please try again.'));
  };

  const [history, setHistory] = useState<any[]>([]);
  const [assessmentStage, setAssessmentStage] = useState('baseline');
  const [assessmentType, setAssessmentType] = useState('baseline');
  const [active, setActive] = useState<Skill | null>(null);
  const [checkpointArea, setCheckpointArea] = useState('');
  const [pendingSkill, setPendingSkill] = useState<Skill | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<any>(null);
  const [selectedLesson, setSelectedLesson] = useState<any>(null);
  const [lessonPendingSkill, setLessonPendingSkill] = useState<Skill | null>(null);
  const selectedLessonRef = useRef<HTMLElement | null>(null);
  useEffect(() => { if (selectedLesson) selectedLessonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [selectedLesson]);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState<number[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [mock, setMock] = useState(false);
  const [mockIndex, setMockIndex] = useState(0);
  const [mockAnswer, setMockAnswer] = useState('');
  const [mockSelected, setMockSelected] = useState<number[]>([]);
  const [mockSeconds, setMockSeconds] = useState(45 * 60);
  const [mockScores, setMockScores] = useState<any[]>([]);
  const [difficulty, setDifficulty] = useState(2);
  const [mockDone, setMockDone] = useState(false);
  const [recording, setRecording] = useState(false);
  const [media, setMedia] = useState<MediaRecorder | null>(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [integrityWarning, setIntegrityWarning] = useState('');
  const [warningCount, setWarningCount] = useState(0);
  const warningOpenRef = useRef(false);
  const cameraPreviewRef = useRef<HTMLVideoElement | null>(null);
  const [user, setUser] = useState<any>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [detBaselineOpen, setDetBaselineOpen] = useState(false);
  const [detBaselineSaving, setDetBaselineSaving] = useState(false);
  const [sessionItems, setSessionItems] = useState<any[]>(mockItems);
  const [guestMode, setGuestMode] = useState(false);
  const [studentPreview, setStudentPreview] = useState(false);
  const [cohort, setCohort] = useState('');
  const [needsCohort, setNeedsCohort] = useState(false);
  const [assignedMaterials, setAssignedMaterials] = useState<any[]>([]);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [accessStatus, setAccessStatus] = useState('checking');
  const [selectedRole, setSelectedRole] = useState('student');
  const [emailAuthMode, setEmailAuthMode] = useState<'login' | 'signup'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [teacherEmails, setTeacherEmails] = useState<string[]>([]);
  const [contactTeacher, setContactTeacher] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [contactNotice, setContactNotice] = useState('');
  useEffect(() => {
    if (tab !== 'Contact teacher' || !user || user.role === 'teacher' || user.role === 'admin') return;
    let active = true;
    setTeachersLoading(true);
    api.get('/api/contact/teachers').then(({ data }) => {
      if (!active) return;
      const emails = Array.isArray(data.teachers) ? data.teachers : [];
      setTeacherEmails(emails);
      setContactTeacher(current => current && emails.includes(current) ? current : (emails[0] || ''));
    }).catch(() => {
      if (active) setContactNotice('We could not load the teacher email list. Please try again later.');
    }).finally(() => { if (active) setTeachersLoading(false); });
    return () => { active = false; };
  }, [tab, user?.userId, user?.role]);
  const sendTeacherEmail = (event: any) => {
    event.preventDefault();
    if (!contactTeacher || !contactMessage.trim()) {
      setContactNotice('Choose a teacher and write your question before continuing.');
      return;
    }
    const subject = encodeURIComponent(contactSubject.trim() || 'Question from an ISOMO Prep Center student');
    const body = encodeURIComponent(contactMessage.trim() + '\\n\\nFrom: ' + (user?.name || user?.email || 'ISOMO Prep Center student') + (user?.email ? ' (' + user.email + ')' : ''));
    window.location.href = 'mailto:' + contactTeacher + '?subject=' + subject + '&body=' + body;
    setContactNotice('Your email draft is ready in your device’s default email application. Review it and press Send there.');
  };
  const [themePreference, setThemePreference] = useState<'light' | 'dark' | 'default'>(() => {
    try {
      const saved = localStorage.getItem('isomo_theme_preference');
      return saved === 'light' || saved === 'dark' ? saved : 'default';
    } catch { return 'default'; }
  });
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const resolved = themePreference === 'default' ? (media.matches ? 'dark' : 'light') : themePreference;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
    };
    applyTheme();
    if (themePreference === 'default') media.addEventListener?.('change', applyTheme);
    try { localStorage.setItem('isomo_theme_preference', themePreference); } catch {}
    return () => media.removeEventListener?.('change', applyTheme);
  }, [themePreference]);
  const submitEmailAuth = async (event: any) => {
    event.preventDefault();
    const email = authEmail.trim().toLowerCase();
    if (!email || !authPassword) { setNotice('Enter your email address and password.'); return; }
    if (emailAuthMode === 'signup' && authPassword.length < 8) { setNotice('Choose a password with at least 8 characters.'); return; }
    setAuthBusy(true);
    setNotice('');
    window.localStorage.setItem('isomo_requested_role', selectedRole);
    try {
      if (emailAuthMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: authPassword });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password: authPassword,
          options: { emailRedirectTo: window.location.origin, data: { requested_role: selectedRole, full_name: email.split('@')[0] } },
        });
        if (error) throw error;
        if (!data.session) {
          setNotice('Your account has been created. Supabase requires email verification for new accounts on this platform; please verify your address once, then return here and sign in with your password.');
        } else {
          setNotice('Your account is created. Your access will follow ISOMO approval rules.');
        }
      }
    } catch (error: any) {
      const message = error?.message || 'Email sign-in could not be completed. Please check your details and try again.';
      setNotice(message.toLowerCase().includes('invalid login credentials') ? 'Email or password is incorrect. If your account was previously created using a sign-in link, use Google or contact the administrator to arrange a password setup.' : message);
    } finally {
      setAuthBusy(false);
    }
  };
  const handleAvatarSelection = (event: any) => {
    const file = event.target.files?.[0] as File | undefined;
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setNotice('Please choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotice('Your profile picture must be 5 MB or smaller.');
      return;
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };
  const cancelAvatarPreview = () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview('');
    setAvatarFile(null);
  };
  const saveAvatar = async () => {
    if (!avatarFile || !user) return;
    setAvatarUploading(true);
    try {
      const extension = avatarFile.type === 'image/png' ? 'png' : avatarFile.type === 'image/webp' ? 'webp' : 'jpg';
      const filePath = user.userId + '/avatar.' + extension;
      const { error: uploadError } = await supabase.storage.from('avatars').upload(filePath, avatarFile, {
        upsert: true,
        contentType: avatarFile.type,
        cacheControl: '3600',
      });
      if (uploadError) throw uploadError;
      const publicUrl = supabase.storage.from('avatars').getPublicUrl(filePath).data.publicUrl + '?v=' + Date.now();
      const { error: profileError } = await supabase.auth.updateUser({ data: { avatar_url: publicUrl } });
      if (profileError) throw profileError;
      setUser((current: any) => current ? { ...current, picture: publicUrl } : current);
      setNotice('Your profile picture has been updated.');
      cancelAvatarPreview();
    } catch (error: any) {
      setNotice(error?.message || 'Your profile picture could not be saved. Please try again.');
    } finally {
      setAvatarUploading(false);
    }
  };
  const removeAvatar = async () => {
    if (!user) return;
    try {
      const { error } = await supabase.auth.updateUser({ data: { avatar_url: null } });
      if (error) throw error;
      await supabase.storage.from('avatars').remove([
        user.userId + '/avatar.jpg',
        user.userId + '/avatar.png',
        user.userId + '/avatar.webp',
      ]);
      setUser((current: any) => current ? { ...current, picture: null } : current);
      setNotice('Your profile picture has been removed.');
    } catch (error: any) {
      setNotice(error?.message || 'Your profile picture could not be removed. Please try again.');
    }
  };
  const openProfileEditor = () => { setProfileName(String(user?.name || '')); setProfileOpen(true); };
  const saveProfile = async () => {
    if (!user) return;
    const cleanName = profileName.trim();
    if (!cleanName) { setNotice('Please enter your name.'); return; }
    setProfileSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ data: { full_name: cleanName } });
      if (error) throw error;
      if (cohort) await api.post('/api/profile', { cohort });
      setUser((current: any) => current ? { ...current, name: cleanName } : current);
      setProfileOpen(false);
      setNotice('Your profile details have been updated.');
    } catch (error: any) {
      setNotice(error?.message || 'Your profile could not be updated. Please try again.');
    } finally { setProfileSaving(false); }
  };
  const isTeacherAccount = ['teacher','admin'].includes(String(user?.role || '')) || String(user?.email || '').toLowerCase() === 'manasse@icircles.rw';
  const isTeacher = isTeacherAccount && !studentPreview;
  useEffect(() => { if (user && isTeacher) setTab('Teacher dashboard'); }, [user?.userId, isTeacher]);
  useEffect(() => {
    let mounted = true;
    let loadingUserId = '';
    let loadedUserId = '';

    const loadAccount = async (supabaseUser: any) => {
      if (!mounted || !supabaseUser?.id) return;
      if (loadingUserId === supabaseUser.id || loadedUserId === supabaseUser.id) return;
      loadingUserId = supabaseUser.id;
      setAccountReady(false);
      const current = {
        userId: supabaseUser.id,
        email: supabaseUser.email,
        name: supabaseUser.user_metadata?.full_name || supabaseUser.user_metadata?.name || supabaseUser.email,
        picture: supabaseUser.user_metadata?.avatar_url,
        scope: 'email profile',
      };
      setUser(current);
      try {
        const requestedRole = window.localStorage.getItem('isomo_requested_role');
        const accessResult = await api.get(requestedRole ? '/api/access/status?role=' + encodeURIComponent(requestedRole) : '/api/access/status');
        window.localStorage.removeItem('isomo_requested_role');
        const access = accessResult.data;
        if (!mounted) return;
        setAccessStatus(access.status || 'pending');
        setUser({ ...current, role: access.role || requestedRole || 'student' });
        if (access.status === 'approved') {
          const [{ data }, journey, report, profile, assigned] = await Promise.all([
            api.get('/api/progress'),
            api.get('/api/journey'),
            api.get('/api/my-report'),
            api.get('/api/profile'),
            api.get('/api/assignments'),
          ]);
          if (mounted && data.progress) setProgress(data.progress);
          if (mounted) setAssessmentStage(journey.data.stage || 'baseline');
          if (mounted) setHistory((report.data.assessments || []).sort((a: any,b: any)=>b.createdAt-a.createdAt).map((x: any)=>({...x,date:new Date(x.createdAt).toISOString()})));
          if (mounted) {
            setCohort(profile.data.cohort || '');
            setNeedsCohort(!profile.data.cohort && String(current.email || '').toLowerCase() !== 'manasse@icircles.rw');
            setAssignedMaterials(assigned.data.assignments || []);
          }
          if (mounted) setCloudLoaded(true);
        }
        loadedUserId = supabaseUser.id;
      } catch (error: any) {
        if (mounted) {
          setAccessStatus('error');
          setNotice(error?.message || 'Your account is signed in, but we could not verify approval or load cloud progress. Please try again.');
        }
      } finally {
        loadingUserId = '';
        if (mounted) setAccountReady(true);
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        loadedUserId = '';
        loadingUserId = '';
        if (mounted) {
          setUser(null);
          setAccessStatus('checking');
          setAccountReady(true);
          setCloudLoaded(false);
        }
        return;
      }
      if (session?.user && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'USER_UPDATED')) {
        // Defer work outside the auth callback to avoid blocking Supabase's auth lock.
        Promise.resolve().then(() => loadAccount(session.user));
      }
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (data.session?.user) return loadAccount(data.session.user);
      if (mounted) setAccountReady(true);
    }).catch((error: any) => {
      if (mounted) {
        setAccessStatus('error');
        setNotice(error?.message || 'We could not restore your sign-in. Please refresh and try again.');
        setAccountReady(true);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (user && user.role !== 'teacher' && user.role !== 'admin' && accountReady && cloudLoaded && !guestMode) {
      const baseline = progress._det_baseline;
      if (!baseline || (!baseline.completedAt && !baseline.skippedAt)) setDetBaselineOpen(true);
    } else {
      setDetBaselineOpen(false);
    }
  }, [user?.userId, user?.role, accountReady, cloudLoaded, guestMode, progress._det_baseline]);
  const saveDetBaseline = async (skip = false) => {
    setDetBaselineSaving(true);
    const marks = { ...(progress._prior_skill_marks || {}) };
    const invalid = skillAreas.filter(key => marks[key] !== '' && marks[key] != null && (Number(marks[key]) < 10 || Number(marks[key]) > 160 || !Number.isFinite(Number(marks[key]))));
    if (!skip && invalid.length) {
      setNotice('Each DET subscore must be between 10 and 160. You may leave any fields blank.');
      setDetBaselineSaving(false);
      return;
    }
    if (!skip && !skillAreas.some(key => marks[key] !== '' && marks[key] != null)) {
      setNotice('Enter at least one previous DET subscore, or choose to do this later.');
      setDetBaselineSaving(false);
      return;
    }
    const next = {
      ...progress,
      _prior_skill_marks: marks,
      _det_baseline: skip
        ? { skippedAt: new Date().toISOString() }
        : { overall: detOverallCalculated, completedAt: new Date().toISOString(), source: 'student-reported-official-DET-result' },
    };
    setProgress(next);
    try {
      await api.post('/api/progress', { progress: next });
      setDetBaselineOpen(false);
      setNotice(skip ? 'You can add your DET results any time from Skill Practice.' : 'Your DET results are saved. Your study priorities have been personalised.');
    } catch {
      setNotice('We could not sync your DET results. Please try saving again.');
    } finally {
      setDetBaselineSaving(false);
    }
  };
  useEffect(() => {
    if (user && accountReady && cloudLoaded) {
      api.post('/api/progress', { progress }).catch(() =>
        setNotice('Progress remains saved on this device. Cloud sync will retry next time you practise.')
      );
    }
  }, [progress, user, accountReady, cloudLoaded]);
  useEffect(() => {
    if (!mock || mockDone) return;
    const t = setInterval(() => setMockSeconds(s => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [mock, mockDone]);
  useEffect(() => {
    if (!cameraStream || !cameraPreviewRef.current) return;
    cameraPreviewRef.current.srcObject = cameraStream;
    cameraPreviewRef.current.play().catch(() => {});
  }, [cameraStream, mock]);
  useEffect(() => {
    if (!mock) return;
    const warn = (message: string) => {
      if (warningOpenRef.current) return;
      warningOpenRef.current = true;
      setWarningCount(count => count + 1);
      setIntegrityWarning(message);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') warn('You left the test tab or switched to another window. Return to the test and keep your attention on the screen. Your practice test has not been cancelled.');
    };
    const onBlur = () => warn('The test window lost focus. Keep the test window active and avoid using other applications. Your practice test will continue.');
    const onFullscreen = () => {
      if (!document.fullscreenElement) warn('Full-screen mode was exited. Return to full-screen mode and continue your practice test.');
    };
    const onPaste = (event: ClipboardEvent) => {
      event.preventDefault();
      warn('Pasting answers is not allowed in DET-style practice. Write your response independently. Your practice test will continue.');
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && ['c', 'v', 'x'].includes(event.key.toLowerCase())) {
        event.preventDefault();
        warn('Copying, cutting or pasting during the test is not allowed in DET-style practice. Continue with your own response.');
      }
    };
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      warn('Keep the test focused and do not use browser context-menu tools during this practice session.');
    };
    const videoTrack = cameraStream?.getVideoTracks()[0];
    const onCameraEnded = () => warn('The camera feed has stopped. Check your camera connection and allow access again before your next practice test. This session is not cancelled.');
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('paste', onPaste);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onKeyDown);
    videoTrack?.addEventListener('ended', onCameraEnded);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown);
      videoTrack?.removeEventListener('ended', onCameraEnded);
    };
  }, [mock, cameraStream]);
  useEffect(() => {
    if (mock && mockSeconds === 0 && !mockDone) finishMock();
  }, [mockSeconds, mock, mockDone]);
  const completed = skills.filter(s => (progress[s.id] || 0) >= 70).length;
  const average = skills.length
    ? Math.round(
        skills.reduce((n, s) => n + (progress[s.id] || 0), 0) / skills.length
      )
    : 0;
  const estimated = Math.min(
    160,
    Math.max(10, Math.round((85 + average * 0.75) / 5) * 5)
  );
  const saveCohort = async () => {
    if (!cohort) return;
    try { await api.post('/api/profile', { cohort }); setNeedsCohort(false); setNotice('Welcome to ISOMO Academy. Your cohort has been saved.'); }
    catch { setNotice('We could not save your cohort. Please try again.'); }
  };
  const updateJourney = (stage: string) => {
    setAssessmentStage(stage);
    if (user) api.post('/api/journey', { stage }).catch(() => setNotice('Your learning stage could not be synced. Please refresh while signed in.'));
  };
  const saveSkillScore = (skillId: string, score: number) => {
    const area = skills.find(s => s.id === skillId)?.area || '';
    setProgress(p => {
      const next = { ...p, [skillId]: Math.max(p[skillId] || 0, score), ...(area ? { _last_skill_area: area } : {}) };
      api.post('/api/progress', { progress: next }).catch(() => setNotice('Your practice score is saved locally, but cloud sync needs another attempt.'));
      return next;
    });
    api.post('/api/activity', { activityType: 'skill_practice', skill: skillId, score }).catch(() => {});
    const attempted = new Set([...Object.keys(progress).filter(k => skills.some(s => s.id === k)), skillId]);
    if (assessmentStage === 'skills' && attempted.size >= skills.length) updateJourney('endline');
    else if (assessmentStage === 'skills' && attempted.size >= Math.ceil(skills.length / 2)) updateJourney('midline');
  };
  const lessonForSkill: Record<string, string> = {
    'read-select': 'read-select',
    'fill-blanks': 'fill-blanks',
    'read-complete': 'read-complete',
    'interactive-reading': 'academic-reading',
    'listen-type': 'listening',
    'interactive-listening': 'listening',
    'write-photo': 'photo-description',
    'interactive-writing': 'writing',
    'writing-sample': 'writing',
    'speak-photo': 'photo-description',
    'read-speak': 'speaking',
    'interactive-speaking': 'speaking',
    'speaking-sample': 'speaking',
  };
  const openSkillPractice = (s: Skill) => {
    setActive(s);
    setAnswer('');
    setChecked([]);
    setResult(null);
    setAudioUrl('');
    setTab('Practice');
  };
  const markLessonStudied = async (lessonId: string) => {
    const next = { ...progress, _lessons_studied: { ...(progress._lessons_studied || {}), [lessonId]: new Date().toISOString() } };
    try {
      await api.post('/api/progress', { progress: next });
      setProgress(next);
      setNotice('Lesson marked as studied. The related assessment is now unlocked.');
      if (lessonPendingSkill && lessonForSkill[lessonPendingSkill.id] === lessonId) {
        const nextSkill = lessonPendingSkill;
        setLessonPendingSkill(null);
        setSelectedLesson(null);
        openSkillPractice(nextSkill);
      }
    } catch {
      setNotice('We could not sync your lesson completion. Please try again before starting the assessment.');
    }
  };
  const startSkill = (s: Skill) => {
    if (studentPreview) { setNotice('Student preview is read-only. Sign in with a student account to complete practice and save scores.'); return; }
    if (!user) { setNotice('Please sign in before starting your private baseline assessment and saving your progress.'); return; }
    if (['baseline','midline','endline'].includes(assessmentStage)) { beginMock(assessmentStage); return; }
    const requiredLessonId = lessonForSkill[s.id];
    if (requiredLessonId && !progress._lessons_studied?.[requiredLessonId]) {
      const requiredLesson = internalLessons.find(lesson => lesson.id === requiredLessonId);
      if (requiredLesson) {
        setLessonPendingSkill(s);
        setSelectedLesson(requiredLesson);
        setTab('Learning library');
        setNotice('Study the required teaching material and mark it as studied before this skill assessment can begin.');
      }
      return;
    }
    const previousArea = String(progress._last_skill_area || '');
    if (previousArea && previousArea !== s.area && !progress['_checkpoint_' + previousArea]) {
      setPendingSkill(s);
      setCheckpointArea(previousArea);
      return;
    }
    openSkillPractice(s);
  };
  const assess = async (
    kind: string,
    prompt: string,
    response: string,
    audioBase64?: string,
    mimeType?: string
  ) => {
    setBusy(true);
    setResult(null);
    try {
      const { data } = await api.post('/api/assess', {
        kind,
        prompt,
        response,
        audio: audioBase64,
        mimeType,
      });
      setResult(data as Result);
      return data as Result;
    } catch (e) {
      setNotice(
        'AI feedback is temporarily unavailable. Your answer is saved locally; please try the assessment again.'
      );
      const fallback: Result = {
        score: Math.max(
          35,
          Math.min(80, Math.round(response.trim().split(/\s+/).length * 1.4))
        ),
        feedback:
          'A local practice estimate is shown because the AI assessor could not be reached. This is not a calibrated DET score. Review the task rubric and try again.',
        strengths: ['You attempted the task.'],
        improvements: [
          'Retry AI feedback when the connection is available.',
          'Develop your response with specific details and examples.',
        ],
      };
      setResult(fallback);
      return fallback;
    } finally {
      setBusy(false);
    }
  };
  const submitSkill = async () => {
    if (!active) return;
    if (
      [
        'read-select',
        'fill-blanks',
        'interactive-reading',
        'interactive-listening',
        'read-complete',
        'listen-type',
      ].includes(active.id)
    ) {
      const score =
        active.id === 'read-select'
          ? checked.includes(0) && checked.includes(2) && checked.length === 2
            ? 100
            : Math.max(0, 100 - checked.length * 20)
          : estimateObjective(answer, { a: active.answer });
      setResult({
        score,
        feedback:
          score >= 80
            ? 'Strong accuracy. Keep practising under strict time limits.'
            : 'Review the explanation, identify the clue you missed, and try a new item.',
        strengths:
          score >= 80
            ? ['Accurate recognition and interpretation.']
            : ['You completed the exercise.'],
        improvements:
          score >= 80
            ? ['Increase speed without sacrificing accuracy.']
            : [
                'Look for grammatical and contextual clues before selecting an answer.',
              ],
      });
      saveSkillScore(active.id, score);
    } else {
      const evaluation = await assess(
        active.area === 'Writing' ? 'writing' : 'speaking',
        active.prompt,
        answer
      );
      if (evaluation) saveSkillScore(active.id, evaluation.score);
    }
  };
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = e => chunks.push(e.data);
      recorder.onstop = () => {
        const blob = new Blob(chunks, {
          type: recorder.mimeType || 'audio/webm',
        });
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach(t => t.stop());
      };
      recorder.start();
      setMedia(recorder);
      setRecording(true);
    } catch {
      setNotice(
        'Microphone access is unavailable. You can type your spoken response in the answer box instead.'
      );
    }
  };
  const stopRecording = () => {
    if (media && media.state !== 'inactive') {
      media.stop();
      setRecording(false);
    }
  };
  const scoreRecording = async () => {
    if (!audioUrl || !active) return;
    setBusy(true);
    setResult(null);
    try {
      const blob = await (await fetch(audioUrl)).blob();
      if (blob.size > 1900000) {
        setNotice(
          'This recording is too large to assess. Record a shorter answer (under about 90 seconds).'
        );
        setBusy(false);
        return;
      }
      const base64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1]);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      await assess(
        'speaking',
        active.prompt,
        'Recorded spoken response',
        base64,
        blob.type
      );
    } catch {
      setNotice(
        'Could not process the recording. Please try again or type your response.'
      );
      setBusy(false);
    }
  };
  const beginMock = async (requestedStage?: string) => {
    if (studentPreview) { setNotice('Student preview is read-only. Use a student account to take assessments and save results.'); return; }
    if (!user) { setNotice('Please sign in before starting an adaptive assessment. Your results are private to your account.'); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setNotice('A camera is required for this practice simulation. Open the app in a browser with camera support and try again.'); return; }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    } catch {
      setNotice('Camera access is needed to start the DET-style practice test. Allow camera permission in your browser settings, then try again. The camera preview stays on this device and is not recorded or uploaded.');
      return;
    }
    cameraStream?.getTracks().forEach(track => track.stop());
    setCameraStream(stream);
    warningOpenRef.current = false;
    setIntegrityWarning('');
    setWarningCount(0);
    let fullscreenFailed = false;
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    } catch {
      fullscreenFailed = true;
    }
    const stage = requestedStage || (['baseline','midline','endline'].includes(assessmentStage) ? assessmentStage : 'practice');
    setAssessmentType(stage);
    api.post('/api/activity', { activityType: 'test_started', details: stage }).catch(() => {});
    const balanced = ['Reading', 'Listening', 'Writing', 'Speaking'].flatMap(area => {
      const pool = allMockItems.filter(item => item.area === area).sort(() => Math.random() - 0.5);
      return pool.slice(0, 5);
    }).sort(() => Math.random() - 0.5);
    setSessionItems(balanced);
    setMock(true);
    setMockDone(false);
    setMockIndex(0);
    setMockSeconds(2700);
    setMockScores([]);
    setDifficulty(2);
    setMockAnswer('');
    setMockSelected([]);
    setTab('Mock test');
    if (fullscreenFailed) {
      warningOpenRef.current = true;
      setWarningCount(1);
      setIntegrityWarning('Your browser did not allow full-screen mode. Use the full-screen control if available and keep this test window active. Your practice test will continue.');
    }
  };
  const currentMock = sessionItems[mockIndex];
  const submitMock = async () => {
    if (!currentMock) return;
    let score = 0;
    if (currentMock.open) {
      const evaluation = await assess(
        currentMock.area === 'Writing' ? 'writing' : 'speaking',
        currentMock.q,
        mockAnswer
      );
      score = evaluation?.score ?? Math.min(85, Math.max(30, mockAnswer.trim().split(/\s+/).length * 2));
    } else if (currentMock.type === 'Read and Select')
      score = estimateObjective(mockSelected.join(','), { a: currentMock.a });
    else if (currentMock.expected)
      score = estimateObjective(mockAnswer, { expected: currentMock.expected });
    else score = estimateObjective(mockAnswer, { a: currentMock.a });
    if (score < 70) {
      try {
        const mistakeKey = 'isomo_mistakes_' + (user?.userId || 'guest');
        const saved = JSON.parse(localStorage.getItem(mistakeKey) || '[]');
        const expected = currentMock.expected || currentMock.a || 'Review the relevant skill lesson and retry this question.';
        const mistake = { id: crypto.randomUUID(), type: currentMock.type, area: currentMock.area, question: currentMock.q, response: currentMock.opts ? mockSelected.map((i:number)=>currentMock.opts[i]).join(', ') : mockAnswer, expected: Array.isArray(expected) ? expected.join(', ') : String(expected), score: Math.round(score), createdAt: new Date().toISOString() };
        localStorage.setItem(mistakeKey, JSON.stringify([mistake, ...saved].slice(0,100)));
      } catch { /* Keep the assessment running if local mistake storage is unavailable. */ }
    }
    const itemScore = {
      type: currentMock.type,
      area: currentMock.area,
      score: Math.round(score),
      difficulty,
    };
    const updated = [...mockScores, itemScore];
    setMockScores(updated);
    const nextDifficulty = Math.max(1, Math.min(5, difficulty + (score >= 75 ? 1 : -1)));
    setDifficulty(nextDifficulty);
    if (mockIndex < sessionItems.length - 1) {
      setSessionItems(items => {
        const next = [...items];
        const nextArea = next[mockIndex + 1].area;
        const used = new Set(next.slice(0, mockIndex + 1).map((x: any) => x.id || x.q));
        const candidates = allMockItems.filter((x: any) =>
          x.area === nextArea && x.difficulty === nextDifficulty && !used.has(x.id || x.q)
        );
        if (candidates.length) next[mockIndex + 1] = candidates[Math.floor(Math.random() * candidates.length)];
        return next;
      });
    }
    setMockAnswer('');
    setMockSelected([]);
    if (mockIndex >= sessionItems.length - 1) {
      setMockScores(updated);
      finishMock(updated);
    } else setMockIndex(i => i + 1);
  };
  const finishMock = (scores = mockScores) => {
    setMockDone(true);
    setMock(false);
    cameraStream?.getTracks().forEach(track => track.stop());
    setCameraStream(null);
    warningOpenRef.current = false;
    setIntegrityWarning('');
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    const data = scores.length ? scores : mockScores;
    const avg = data.length
      ? Math.round(
          data.reduce((n: any, x: any) => n + x.score, 0) / data.length
        )
      : 0;
    const by = (area: string) => {
      const a = data.filter((x: any) => x.area === area);
      return a.length
        ? Math.round(a.reduce((n: any, x: any) => n + x.score, 0) / a.length)
        : 0;
    };
    const overall = Math.min(
      160,
      Math.max(10, Math.round((85 + avg * 0.75) / 5) * 5)
    );
    const report = {
      date: new Date().toISOString(),
      stage: assessmentType,
      overall,
      reading: Math.round((85 + by('Reading') * 0.75) / 5) * 5,
      listening: Math.round((85 + by('Listening') * 0.75) / 5) * 5,
      writing: Math.round((85 + by('Writing') * 0.75) / 5) * 5,
      speaking: Math.round((85 + by('Speaking') * 0.75) / 5) * 5,
      items: data,
    };
    const recommendations = ['Reading','Listening','Writing','Speaking'].map(area => ({ area, score: report[area.toLowerCase()] })).sort((a,b)=>a.score-b.score).slice(0,2).map(x => x.area + ': prioritise timed practice and review errors (current practice estimate ' + x.score + '/160).');
    api.post('/api/assessment', { stage: assessmentType, overall, reading: report.reading, listening: report.listening, writing: report.writing, speaking: report.speaking, items: data, recommendations }).catch(() => setNotice('The assessment is complete, but its cloud report could not be saved. Please retry sync.'));
    api.post('/api/activity', { activityType: 'test_completed', details: assessmentType, score: avg }).catch(() => {});
    if (assessmentType === 'baseline' || assessmentType === 'midline') updateJourney('skills');
    if (assessmentType === 'endline') updateJourney('complete');
    setHistory(h => [report, ...h].slice(0, 20));
    setTab('Results');
  };
  const speakText = (text: string) => {
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.88;
      speechSynthesis.speak(u);
    }
  };
  const nav = [
    ['Home', Home],
    ['Cohort chat', MessageCircle],
    ['My dashboard', BarChart3],
    ['Skill practice', BookOpen],
    ['Learning library', GraduationCap],
    ['Study toolkit', Sparkles],
    ['AI Study Coach', Brain],
    ['Mock test', Target],
    ['Results', BarChart3],
    ['Contact teacher', ExternalLink],
    ['Teacher dashboard', GraduationCap],
  ] as const;
  const goBack = () => {
    const previousPage = pageHistoryRef.current.pop();
    if (!previousPage) return;
    skipBackTrackingRef.current = true;
    setTab(previousPage);
    setActive(null);
    setResult(null);
  };
  // Keep a pair of same-document history entries so Android/browser Back
  // produces popstate even when the installed PWA is on its launch page.
  useEffect(() => {
    const armBackGuard = () => {
      window.history.pushState({ isomoBackGuard: true, guard: 1 }, '', window.location.href);
      window.history.pushState({ isomoBackGuard: true, guard: 2 }, '', window.location.href);
    };
    armBackGuard();
    const handleAppBack = () => {
      if (allowExitRef.current) return;
      // Re-arm immediately before changing the React view. This prevents the
      // next hardware Back press from falling through to the browser by accident.
      window.history.pushState({ isomoBackGuard: true }, '', window.location.href);
      if (exitPromptOpenRef.current) {
        setExitPromptOpen(false);
        return;
      }
      if (backTabRef.current === 'Home') {
        setExitPromptOpen(true);
        return;
      }
      if (pageHistoryRef.current.length > 0) {
        goBack();
      } else {
        setTab('Home');
        setActive(null);
        setResult(null);
        setMock(false);
      }
    };
    window.addEventListener('popstate', handleAppBack);
    return () => window.removeEventListener('popstate', handleAppBack);
  }, []);
  const confirmAppExit = () => {
    allowExitRef.current = true;
    setExitPromptOpen(false);
    // A web app cannot forcibly close its own installed PWA window. Sending
    // the user to the Academy's external site hands navigation back to Chrome.
    window.location.assign('https://www.isomo-rw.com/isomo-academy/');
  };
  const returnHomeFromExitPrompt = () => {
    setExitPromptOpen(false);
    pageHistoryRef.current = [];
    currentTabRef.current = 'Home';
    skipBackTrackingRef.current = true;
    setTab('Home');
    setActive(null);
    setResult(null);
    setMock(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const go = (name: string) => {
    if (studentPreview && ['Skill practice','Mock test','Results'].includes(name)) { setNotice('Student preview is read-only. Sign in with a student account to practise, take tests and view private progress.'); return; }
    if (isTeacher && !['Teacher dashboard','Cohort chat','Language Learning','Projects'].includes(name)) { setNotice('The teacher workspace is separate. Teachers manage learners and assign materials here; tests and student lessons are not available on teacher accounts.'); return; }
    if (['DET','SAT World','Cohort chat','Skill practice','Mock test','Results','My dashboard','Study toolkit','AI Study Coach','Game Zone','Projects'].includes(name) && !user) { setNotice('Create a student account or sign in to practise and save your private progress.'); return; }
    if (['Skill practice','Mock test','Results'].includes(name) && ['baseline','midline','endline'].includes(assessmentStage)) { beginMock(assessmentStage); return; }
    setTab(name);
    setActive(null);
    setResult(null);
  };
  if (!accountReady) return <div className="entry-screen"><div className="entry-card"><a href="https://www.isomo-rw.com/isomo-academy/" aria-label="Visit Isomo Academy website"><img className="entry-logo" src="https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png" alt="Isomo Academy"/></a><p>Preparing your learning space…</p></div></div>;
  if (!user && !guestMode) return <div className="entry-screen"><div className="entry-card"><a href="https://www.isomo-rw.com/isomo-academy/" aria-label="Visit Isomo Academy website"><img className="entry-logo" src="https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png" alt="Isomo Academy"/></a><div className="eyebrow dark">ISOMO ACADEMY · DET · SAT · LEARNING</div><h1>Welcome to ISOMO Prep Center</h1><p>Your home for DET and SAT preparation, learning games, study resources and scholar community. Students and teachers can sign in using Google or an email address and password.</p><label className="profile-field-label" htmlFor="requested-role">I want to join as</label><select id="requested-role" className="teacher-input" value={selectedRole} onChange={e => setSelectedRole(e.target.value)}><option value="student">Student</option><option value="teacher">Teacher</option></select><div className="entry-options"><button className="entry-option" onClick={async () => { try { await auth.signInWithGoogle(selectedRole); } catch (error: any) { setNotice(error?.message || 'Google sign-in could not start. Please retry.'); } }}><strong>Continue with Google</strong><span>Use your Google account to sign in or request access.</span></button></div><form className="auth-form" onSubmit={submitEmailAuth}><div className="auth-mode-switch"><button type="button" className={emailAuthMode === 'login' ? 'active' : ''} onClick={() => { setEmailAuthMode('login'); setNotice(''); }}>Sign in</button><button type="button" className={emailAuthMode === 'signup' ? 'active' : ''} onClick={() => { setEmailAuthMode('signup'); setNotice(''); }}>Create account</button></div><label className="profile-field-label" htmlFor="auth-email">Email address</label><input id="auth-email" className="teacher-input" type="email" autoComplete="email" required value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="you@example.com"/><label className="profile-field-label" htmlFor="auth-password">Password</label><input id="auth-password" className="teacher-input" type="password" autoComplete={emailAuthMode === 'login' ? 'current-password' : 'new-password'} minLength={8} required value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder={emailAuthMode === 'signup' ? 'At least 8 characters' : 'Enter your password'}/><button className="btn primary full" type="submit" disabled={authBusy}>{authBusy ? 'Please wait…' : emailAuthMode === 'login' ? 'Sign in with email' : 'Create student / teacher account'}</button></form>{notice && <div className="note-box" role="status">{notice}</div>}<div className="entry-options"><button className="entry-option guest-option" onClick={() => { setGuestMode(true); setTab('Home'); }}><strong>Use without logging in</strong><span>Explore the public learning library. Personal progress and assessments require an approved account.</span></button></div><small>Anyone may register using a valid email address or Google account, as a student or teacher. Every non-admin account must be approved by the ISOMO administrator before lessons, assessments and personal records become available. New email accounts may require one-time email verification under the current security settings.</small></div></div>;
  if (user && accessStatus !== 'approved') return <div className="entry-screen"><div className="entry-card"><div className="eyebrow dark">ISOMO ACCOUNT ACCESS</div><h1>{accessStatus === 'rejected' ? 'Access not approved' : accessStatus === 'error' ? 'Approval check unavailable' : 'Your account is awaiting approval'}</h1><p>{accessStatus === 'rejected' ? 'Your request was not approved. Please contact the ISOMO Academy administrator if you believe this is a mistake.' : accessStatus === 'error' ? 'We could not confirm your account status. Please try again.' : 'Your sign-in was successful, but access to lessons, assessments and personal records is restricted until the ISOMO administrator approves your account.'}</p><p><strong>Signed in as:</strong> {user.email}</p><button className="btn primary full" onClick={async () => { try { const { data } = await api.get('/api/access/status?role=' + encodeURIComponent(user?.role || 'student')); setAccessStatus(data.status); setUser((current:any) => current ? {...current, role:data.role} : current); if (data.status === 'approved') window.location.reload(); } catch (error:any) { setNotice(error?.message || 'Approval status could not be refreshed.'); } }}>Check approval status</button><button className="btn outline full" onClick={async () => { await auth.signOut(); setUser(null); setAccessStatus('checking'); setAccountReady(true); }}>Sign out</button></div></div>;
  if (user && !isTeacher && needsCohort) return <div className="entry-screen"><div className="entry-card"><div className="eyebrow dark">STUDENT PROFILE · REQUIRED</div><h1>Which cohort are you part of?</h1><p>Select your programme group to help your teacher organise learning and support. Your individual records remain private to you and the authorised teacher.</p><select className="teacher-input" value={cohort} onChange={e => setCohort(e.target.value)}><option value="">Select your cohort</option>{['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'].map(x => <option key={x} value={x}>{x}</option>)}</select><button className="btn primary full" disabled={!cohort} onClick={saveCohort}>Continue to learning</button></div></div>;
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img className="isomo-logo" src="https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png" alt="Isomo Academy" />
        </div>
        <div className="side-label">LEARNING SPACE</div>
        {(isTeacher ? nav.filter(([name]) => ['Teacher dashboard','Cohort chat'].includes(name)) : nav.filter(([name]) => name !== 'Teacher dashboard' && (!guestMode || ['Home','Learning library'].includes(name)))).map(([name, Icon]) => (
          <button
            key={name}
            className={'nav-item ' + (tab === name ? 'selected' : '')}
            onClick={() => go(name)}
          >
            <Icon size={18} />
            <span>{name}</span>
            {name === 'Mock test' && <span className="nav-tag">45 min</span>}
          </button>
        ))}
        <div className="sidebar-bottom">
          <div className="goal-card">
            <div className="goal-icon">
              <Target size={18} />
            </div>
            <strong>Your target</strong>
            <div className="goal-number">145–160</div>
            <p>Build the skills. Trust your preparation.</p>
          </div>
          <a
            className="side-link"
            href="https://www.isomo-rw.com/isomo-academy/"
            target="_blank"
            rel="noreferrer"
          >
            Isomo Academy <ExternalLink size={13} />
          </a>
        </div>
      </aside>
      <main className="main">
        {checkpointArea && <SkillCheckpoint area={checkpointArea} onCancel={() => { setCheckpointArea(''); setPendingSkill(null); }} onPass={() => {
          const target = pendingSkill;
          const next = { ...progress, ['_checkpoint_' + checkpointArea]: true };
          setProgress(next);
          api.post('/api/progress', { progress: next }).catch(() => setNotice('Checkpoint passed, but cloud progress sync needs another attempt.'));
          setCheckpointArea(''); setPendingSkill(null);
          if (target) { setActive(target); setAnswer(''); setChecked([]); setResult(null); setAudioUrl(''); setTab('Practice'); }
        }} />}

        {studentPreview && <div className="note-box" style={{margin:'14px 24px 0',display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}><span><strong>Student preview · Read only</strong><br/>You are viewing the learner experience. Practice submissions, tests and student data changes are disabled.</span><button className="btn outline" onClick={() => { setStudentPreview(false); setTab('Teacher dashboard'); setNotice('You have returned to the teacher management portal.'); }}>Return to teacher portal</button></div>}
        <header className="topbar">
          <div className="mobile-brand">
            <img className="isomo-logo mobile-logo" src="https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png" alt="Isomo Academy" />
          </div>
          <div className="breadcrumb">
            <button className="btn outline" type="button" onClick={goBack} disabled={pageHistoryRef.current.length === 0} aria-label="Go back to previous page" title="Go back to previous page" style={{padding:'8px 11px',marginRight:10,display:'inline-flex',alignItems:'center',gap:6}}>
              <ArrowLeft size={16} /> Back
            </button>
            <button className="btn outline mobile-exit-button" type="button" onClick={() => setExitPromptOpen(true)} aria-label="Exit app" title="Exit app">
              <LogOut size={15} /> Exit
            </button>
            Learning space <ChevronRight size={14} /> <b>{tab}</b>
          </div>
          <div className="top-right">
            <button className="account-button settings-launch-button" type="button" onClick={() => setSettingsOpen(true)} aria-label="Open settings" title="Settings"><Settings size={16}/> Settings</button>
            {user ? <div className="account-actions"><button className="account-button" onClick={openProfileEditor}>Edit profile</button><button className="account-button" onClick={async () => { await auth.signOut(); setUser(null); setProgress({}); setHistory([]); setAssessmentStage('baseline'); setCloudLoaded(false); setAccountReady(true); setNeedsCohort(false); setGuestMode(false); setTab('Home'); }}>Sign out · {user.name || user.email || 'Account'}</button></div> : <button className="account-button" onClick={() => { setGuestMode(false); setAccountReady(true); }}>Choose access</button>}
            <span className="streak">
              <Sparkles size={15} /> Aim higher, every day
            </span>
            {user ? (
              <div className="avatar-tools">
                <label className="avatar avatar-picker" htmlFor="avatar-file-input" title="Add or change profile picture">
                  {user.picture ? <img src={user.picture} alt="Your profile" /> : String(user.name || user.email || 'I').charAt(0).toUpperCase()}
                </label>
                <input id="avatar-file-input" className="avatar-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarSelection} />
                {user.picture && <button className="avatar-remove" type="button" onClick={removeAvatar} title="Remove profile picture" aria-label="Remove profile picture"><X size={12} /></button>}
              </div>
            ) : <div className="avatar">IA</div>}
          </div>
        </header>
        <nav className="primary-module-nav" aria-label="Main sections">
          {[
            ...(!isTeacher && !guestMode ? [
              {label:'DET', icon:BookOpen, target:'DET', hint:'English Test preparation'},
              {label:'SAT WORLD', icon:GraduationCap, target:'SAT World', hint:'SAT Quest and Vocabulary Rush'},
              {label:'GAME', icon:Gamepad2, target:'Game Zone', hint:'Learning games'},
            ] : []),
            {label:'LANGUAGES', icon:Languages, target:'Language Learning', hint:'Learn Kinyarwanda, Swahili, French, Spanish and Chinese'},
            {label:'PROJECTS', icon:FolderKanban, target:'Projects', hint:'Create individual projects and private group workshops'},
            {label:'About', icon:Info, target:'About', hint:'About ISOMO Prep Center'},
            {label:'Groups', icon:Users, target:'Cohort chat', hint:'Cohort community'},
          ].map(item => <button key={item.label} type="button" className={'primary-module-item '+((tab===item.target || (item.target==='DET' && tab==='Skill practice') || (item.target==='Groups' && tab==='Cohort chat'))?'active':'')} onClick={()=>go(item.target)} aria-label={item.hint} title={item.hint}>
            <span className="primary-module-icon"><item.icon size={20}/></span><span>{item.label}</span>
          </button>)}
        </nav>
        {profileOpen && (
          <div className="avatar-preview-backdrop" role="dialog" aria-modal="true" aria-label="Edit your profile">
            <div className="profile-editor-card">
              <div className="eyebrow dark">ACCOUNT SETTINGS</div>
              <h2>Edit profile</h2>
              <label className="profile-field-label">Full name</label>
              <input className="teacher-input" value={profileName} onChange={e => setProfileName(e.target.value)} placeholder="Your full name" autoComplete="name" />
              <label className="profile-field-label">Email address</label>
              <input className="teacher-input" value={user?.email || ''} readOnly />
              <label className="profile-field-label">Cohort</label>
              <select className="teacher-input" value={cohort} onChange={e => setCohort(e.target.value)}><option value="">Select your cohort</option>{['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'].map(x => <option key={x} value={x}>{x}</option>)}</select>
              <p className="profile-help">You can also change your profile picture using the profile image in the top bar.</p>
              <div className="avatar-preview-actions"><button className="btn outline" onClick={() => setProfileOpen(false)} disabled={profileSaving}>Cancel</button><button className="btn primary" onClick={saveProfile} disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save changes'}</button></div>
            </div>
          </div>
        )}
        {avatarPreview && (
          <div className="avatar-preview-backdrop" role="dialog" aria-modal="true" aria-label="Preview profile picture">
            <div className="avatar-preview-card">
              <div className="eyebrow dark">PROFILE PHOTO</div>
              <h2>Preview your picture</h2>
              <p>This photo will appear beside your name in ISOMO Academy.</p>
              <img className="avatar-preview-image" src={avatarPreview} alt="Selected profile preview" />
              <div className="avatar-preview-actions">
                <button className="btn outline" type="button" onClick={cancelAvatarPreview} disabled={avatarUploading}>Cancel</button>
                <button className="btn primary" type="button" onClick={saveAvatar} disabled={avatarUploading}>{avatarUploading ? 'Saving…' : 'Save picture'}</button>
              </div>
            </div>
          </div>
        )}
        {notice && (
          <div className="notice">
            {notice}
            <button onClick={() => setNotice('')}>
              <X size={14} />
            </button>
          </div>
        )}
        {detBaselineOpen && user && !isTeacher && !guestMode && (
          <div className="avatar-preview-backdrop det-baseline-backdrop" role="dialog" aria-modal="true" aria-labelledby="det-baseline-title">
            <div className="profile-editor-card det-baseline-card">
              <div className="eyebrow dark">YOUR STARTING POINT</div>
              <h2 id="det-baseline-title">Have you taken the Duolingo English Test?</h2>
              <p>Enter the scores from your latest official DET score report. ISOMO will use all eight subscores to identify where you should focus first. Your results are self-reported and are not independently verified.</p>
              <div className="previous-overall-score"><span>Automatically calculated DET overall</span><strong>{detOverallCalculated ?? '—'}</strong><small>{detOverallCalculated !== null ? 'Average of Reading, Writing, Listening and Speaking, rounded to the nearest 5.' : 'Enter all four individual subscores to calculate your overall score.'}</small></div>
              <h3>Individual subscores</h3>
              <div className="adaptive-mark-grid">
                {['Reading','Writing','Listening','Speaking'].map(area => <label key={area} className="adaptive-mark-field"><span>{area}</span><input type="number" min="10" max="160" step="1" inputMode="numeric" placeholder="10–160" value={priorMarks[area] ?? ''} onChange={e=>savePriorMark(area,e.target.value)} /></label>)}
              </div>
              <h3>Integrated subscores</h3>
              <div className="adaptive-mark-grid">
                {['Literacy','Comprehension','Conversation','Production'].map(area => <label key={area} className="adaptive-mark-field"><span>{area}</span><input type="number" min="10" max="160" step="1" inputMode="numeric" placeholder="10–160" value={priorMarks[area] ?? ''} onChange={e=>savePriorMark(area,e.target.value)} /></label>)}
              </div>
              <p className="score-disclaimer">Enter any scores you have; blank fields are allowed. Each entered score must be within the official 10–160 DET scale. Your overall is calculated automatically when all four individual subscores are available.</p>
              <div className="avatar-preview-actions">
                <button className="btn outline" onClick={()=>saveDetBaseline(true)} disabled={detBaselineSaving}>Do this later</button>
                <button className="btn primary" onClick={()=>saveDetBaseline(false)} disabled={detBaselineSaving}>{detBaselineSaving ? 'Saving…' : 'Save my DET results'}</button>
              </div>
            </div>
          </div>
        )}
        {integrityWarning && mock && (
          <div className="integrity-overlay">
            <div className="integrity-dialog" role="alertdialog" aria-modal="true" aria-labelledby="integrity-title">
              <div className="integrity-icon">!</div>
              <div className="eyebrow dark">PRACTICE INTEGRITY REMINDER</div>
              <h2 id="integrity-title">Please follow the test rules</h2>
              <p>{integrityWarning}</p>
              <small>Warning {warningCount} · This is an ISOMO practice simulation. No automatic cancellation.</small>
              <button className="btn primary full" onClick={() => { warningOpenRef.current = false; setIntegrityWarning(''); }}>I understand — continue test</button>
            </div>
          </div>
        )}
        {!isTeacher && !guestMode && tab === 'Contact teacher' && (
          <div className="page">
            <div className="page-intro">
              <div className="eyebrow dark">STUDENT SUPPORT</div>
              <h1>Contact your teacher.</h1>
              <p>Write your question here and prepare an email addressed to a teacher registered on the ISOMO platform.</p>
            </div>
            <div className="panel" style={{maxWidth:820}}>
              <div className="panel-head"><div><div className="eyebrow dark">EMAIL YOUR TEACHER</div><h3>Write a question</h3></div><GraduationCap size={24}/></div>
              <form className="auth-form" onSubmit={sendTeacherEmail}>
                <label className="profile-field-label" htmlFor="contact-teacher">Choose a teacher</label>
                <select id="contact-teacher" className="teacher-input" value={contactTeacher} onChange={e => setContactTeacher(e.target.value)} disabled={teachersLoading || !teacherEmails.length}>
                  {teachersLoading && <option value="">Loading teachers…</option>}
                  {!teachersLoading && !teacherEmails.length && <option value="">No approved teacher email is available yet</option>}
                  {teacherEmails.map(email => <option key={email} value={email}>{email}</option>)}
                </select>
                <label className="profile-field-label" htmlFor="contact-subject">Subject</label>
                <input id="contact-subject" className="teacher-input" value={contactSubject} onChange={e => setContactSubject(e.target.value)} placeholder="What is your question about?"/>
                <label className="profile-field-label" htmlFor="contact-message">Your question</label>
                <textarea id="contact-message" className="teacher-input" rows={7} value={contactMessage} onChange={e => setContactMessage(e.target.value)} placeholder="Write your question or explain where you need help…" required/>
                <button className="btn primary full" type="submit" disabled={!contactTeacher || !contactMessage.trim() || teachersLoading}>Prepare email <ArrowRight size={16}/></button>
              </form>
              {contactNotice && <div className="note-box" role="status" style={{marginTop:14}}>{contactNotice}</div>}
              <p style={{marginTop:14,color:'var(--muted)',fontSize:13}}>Your message is written in ISOMO. When you continue, your device opens its default email application with the teacher’s address, subject and message already filled in. You can review and send it there; Gmail is not required.</p>
            </div>
            <div className="panel" style={{maxWidth:820,marginTop:18}}>
              <div className="panel-head"><div><div className="eyebrow dark">DIRECT ADMIN SUPPORT</div><h3>Need help from the administrator?</h3></div><span style={{fontSize:24}}>💬</span></div>
              <p>Contact the ISOMO administrator directly on WhatsApp for account or platform support.</p>
              <a className="btn primary" href="whatsapp://send?phone=250798597486&text=Hello%20ISOMO%20Administrator%2C%20I%20need%20help%20with%20ISOMO%20DET%20Prep.">Message administrator on WhatsApp <ArrowRight size={16}/></a>
            </div>
          </div>
        )}
        {isTeacher && tab === 'Teacher dashboard' && <TeacherDashboard user={user} progress={{}} onViewAsStudent={() => { setStudentPreview(true); setTab('Home'); setNotice('You are viewing the student experience in read-only preview mode. No student scores or activity will be changed.'); }} />}
        {!isTeacher && !guestMode && tab === 'My dashboard' && <StudentGrowthDashboard progress={progress} history={history} user={user} onPractice={() => go('Skill practice')} />}
        {!isTeacher && !guestMode && tab === 'AI Study Coach' && <AIStudyCoach user={user} priorMarks={priorMarks} progress={progress} onPractice={(skill?:string)=>{const s=skills.find(x=>x.area.toLowerCase()===String(skill||'').toLowerCase());if(s)startSkill(s);else go('Skill practice')}} />}
        {!isTeacher && !guestMode && tab === 'Study toolkit' && <LearningToolkit user={user} progress={progress} history={history} onPractice={(skill?:string)=>{if(skill){const s=skills.find(x=>x.area.toLowerCase()===skill.toLowerCase());if(s)startSkill(s);else go('Skill practice')}else go('Skill practice')}} />}
        {!isTeacher && tab === 'Home' && user && !guestMode && (
          <div className="page"><MotivationHub userId={user.userId} name={user.name || user.email || 'Scholar'} /></div>
        )}
        {!isTeacher && tab === 'Home' && (
          <div className="page">
            <section className="program-launchpad" id="program-launchpad">
              <div className="program-launchpad-heading">
                <div><div className="eyebrow dark">EXPLORE ISOMO PREP CENTER</div><h2>Choose where you want to grow.</h2><p>Every program has its own space. Start with a goal, or explore something new.</p></div>
                <span className="program-count">LEARN · PRACTISE · CONNECT</span>
              </div>
              <div className="program-launchpad-grid">
                <button className="program-launch-card det-program" onClick={()=>go('DET')}><span className="program-launch-icon"><BookOpen size={23}/></span><span className="program-launch-tag">ENGLISH PROFICIENCY</span><strong>DET Preparation</strong><span>Build reading, writing, listening and speaking skills with lessons, practice and mock tests.</span><em>Explore DET <ArrowRight size={15}/></em></button>
                <button className="program-launch-card sat-program" onClick={()=>go('SAT World')}><span className="program-launch-icon"><GraduationCap size={23}/></span><span className="program-launch-tag">COLLEGE READINESS</span><strong>SAT World</strong><span>Prepare for Reading & Writing and Math. Explore SAT Quest and Vocabulary Rush.</span><em>Enter SAT World <ArrowRight size={15}/></em></button>
                <button className="program-launch-card game-program" onClick={()=>go('Game Zone')}><span className="program-launch-icon"><Gamepad2 size={23}/></span><span className="program-launch-tag">LEARN BY PLAYING</span><strong>Game Zone</strong><span>Take on interactive challenges that build vocabulary, focus and problem-solving.</span><em>Play and learn <ArrowRight size={15}/></em></button>
                <button className="program-launch-card library-program" onClick={()=>go('Learning library')}><span className="program-launch-icon"><Library size={23}/></span><span className="program-launch-tag">KNOWLEDGE & DISCOVERY</span><strong>Learning Library</strong><span>Explore curated lessons, articles, videos and resources to extend your learning.</span><em>Browse resources <ArrowRight size={15}/></em></button>
                <button className="program-launch-card coach-program" onClick={()=>go('AI Study Coach')}><span className="program-launch-icon"><Sparkles size={23}/></span><span className="program-launch-tag">PERSONALISED SUPPORT</span><strong>AI Study Coach</strong><span>Get guidance, practise skills and work through learning questions with AI support.</span><em>Meet your study coach <ArrowRight size={15}/></em></button>
                <button className="program-launch-card focus-program" onClick={()=>document.dispatchEvent(new Event('isomo-open-focus-music'))}><span className="program-launch-icon">♫</span><span className="program-launch-tag">CALM · CONCENTRATION</span><strong>Focus Music</strong><span>Optional music that follows you across pages while studying.</span><em>Open music controls <ArrowRight size={15}/></em></button><button className="program-launch-card group-program" onClick={()=>go('Cohort chat')}><span className="program-launch-icon"><Users size={23}/></span><span className="program-launch-tag">LEARN TOGETHER</span><strong>Groups & Community</strong><span>Connect with your cohort, share ideas and learn alongside other scholars.</span><em>Open your groups <ArrowRight size={15}/></em></button>
              </div>
            </section>
            <section className="hero">
              <div className="hero-copy">
                <div className="eyebrow">
                  <span></span> ONE CENTER · MANY WAYS TO GROW
                </div>
                <h1>
                  Your goals. Your learning.
                  <br />
                  <em>All in one place.</em>
                </h1>
                <p>
                  Welcome to ISOMO Prep Center: prepare for the DET and SAT, sharpen
                  your skills through games, explore learning resources and grow
                  with your scholar community.
                </p>
                <div className="hero-actions">
                  <button className="btn primary" onClick={() => document.getElementById('program-launchpad')?.scrollIntoView({behavior:'smooth',block:'start'})}>
                    Explore all programs <ArrowRight size={17} />
                  </button>
                  <button className="btn ghost-light" onClick={() => go('My dashboard')}>
                    <BarChart3 size={15} /> My learning dashboard
                  </button>
                </div>
                <div className="hero-foot">
                  <span><CheckCircle2 size={14} /> DET and SAT preparation</span>
                  <span><CheckCircle2 size={14} /> Games, resources and community</span>
                </div>
              </div>
              <div className="hero-art">
                <div className="orbit orbit-one"></div>
                <div className="orbit orbit-two"></div>
                <div className="hero-medal">
                  <Award size={38} />
                  <strong>6</strong>
                  <span>PROGRAMS</span>
                </div>
                <div className="float-card card-a">
                  <BookOpen size={17} />
                  <span>DET Preparation</span>
                </div>
                <div className="float-card card-b">
                  <GraduationCap size={17} />
                  <span>SAT World</span>
                </div>
                <div className="float-card card-c">
                  <Gamepad2 size={17} />
                  <span>Game Zone</span>
                </div>
              </div>
            </section>
            <section className="getting-started-panel">
              <div className="eyebrow dark">A SIMPLE WAY TO GET STARTED</div>
              <h2>Make this space work for your goals.</h2>
              <div className="getting-started-steps">
                <div><span>01</span><strong>Choose a program</strong><p>Open DET Preparation, SAT World, Game Zone or the Learning Library.</p></div>
                <div><span>02</span><strong>Practise consistently</strong><p>Use lessons, challenges and study support to build your skills step by step.</p></div>
                <div><span>03</span><strong>Track and connect</strong><p>Review your learning dashboard and stay connected with your cohort.</p></div>
              </div>
              <div className="getting-started-actions">
                <button className="btn outline" onClick={()=>go('My dashboard')}><BarChart3 size={15}/> View my dashboard</button>
                <button className="btn outline" onClick={()=>go('Study toolkit')}><Sparkles size={15}/> Open study toolkit</button>
              </div>
            </section>
          </div>
        )}
        {!isTeacher && !guestMode && tab === 'SAT World' && user && <SATCenter userId={user.userId} scores={progress._sat_previous_scores || {readingWriting:'',math:''}} onSaveScores={saveSatPreviousScores} onBack={()=>go('Home')}/>}
        {tab === 'Language Learning' && <LanguageLearning />}
        {tab === 'Projects' && user && <ProjectsHub user={user} />}
        {tab === 'About' && (
          <div className="page about-page">
            <div className="about-hero">
              <div className="about-mark"><img src="https://www.isomo-rw.com/wp-content/uploads/2024/01/isomo_academy_white-logo-1024x471.png" alt="ISOMO Academy"/></div>
              <div className="eyebrow">ISOMO ACADEMY · LEARNING WITHOUT LIMITS</div>
              <h1>Welcome to ISOMO Prep Center.</h1>
              <p>A connected learning space for English proficiency, SAT readiness, purposeful practice and a supportive scholar community.</p>
              <a className="about-website-link" href="https://www.isomo-rw.com/isomo-academy/" target="_blank" rel="noreferrer">Visit ISOMO Academy <ExternalLink size={15}/></a>
            </div>
            <div className="about-feature-grid">
              <article><BookOpen size={24}/><h3>DET preparation</h3><p>Build reading, writing, listening and speaking skills with guided lessons, timed practice and progress feedback.</p></article>
              <article><GraduationCap size={24}/><h3>SAT readiness</h3><p>Strengthen Reading and Writing, mathematical reasoning and academic vocabulary.</p></article>
              <article><Gamepad2 size={24}/><h3>Learning through games</h3><p>Use interactive challenges to practise problem-solving, focus and vocabulary.</p></article>
              <article><Users size={24}/><h3>Learn together</h3><p>Connect with your cohort and take part in a community built around shared learning goals.</p></article>
            </div>
            <div className="about-principles"><div className="eyebrow dark">OUR APPROACH</div><h2>Practice with purpose. Progress with confidence.</h2><p>ISOMO Prep Center brings preparation resources and learner support into one place. Your progress is a journey: set a goal, practise consistently, review feedback and return to the skills that need more attention.</p></div>
          </div>
        )}
        {!isTeacher && !guestMode && tab === 'Game Zone' && user && <GameZone userId={user.userId} name={user.name || user.email || 'Scholar'} progress={progress} onBack={() => go('Home')} onStudySkill={(area:string)=>{const skill=skills.find(x=>x.area.toLowerCase()===area.toLowerCase());if(skill)startSkill(skill);else go('Skill practice')}} />}
        {!isTeacher && !guestMode && (tab === 'Skill practice' || tab === 'DET') && (
          <div className="page">
            <div className="page-intro">
              <div className="eyebrow dark">YOUR ADAPTIVE LEARNING JOURNEY</div>
              <h1>Practise with intention.</h1>
              <p>ISOMO uses your previous marks and practice results to identify the skills that need the most attention. Update your marks whenever you receive a new result.</p>
            </div>
            <section className="panel adaptive-marks-panel">
              <div className="eyebrow dark">PERSONALISE YOUR LEARNING</div>
              <h2>Enter your previous skill marks</h2>
              <p>Enter any previous skill marks you have. Each DET score must be between 10 and 160; leave unknown fields blank. Your overall DET score updates automatically when all four individual subscores are entered.</p>
              <div className="adaptive-mark-grid">
                {skillAreas.map(area => <label key={area} className="adaptive-mark-field">
                  <span>{area}</span>
                  <input type="number" min="10" max="160" step="1" inputMode="numeric" placeholder="10–160" value={priorMarks[area] ?? ''} onChange={e=>savePriorMark(area,e.target.value)} onBlur={e=>{if(e.target.value!=='' && Number(e.target.value)<10){setNotice('DET subscores must be at least 10.');return;}persistPriorMarks();}}/>
                </label>)}
              </div>
              <p className="score-disclaimer">Individual subscores: Reading, Writing, Listening and Speaking. Integrated subscores: Literacy, Comprehension, Conversation and Production. Each is scored from 10–160.</p>
              <div className="previous-overall-score"><span>Automatically calculated DET overall</span><strong>{detOverallCalculated ?? '—'}</strong><small>{detOverallCalculated !== null ? 'Based on the average of your four individual subscores, rounded to the nearest 5.' : 'Enter Reading, Writing, Listening and Speaking to calculate your overall score.'}</small></div>
              <p className="score-disclaimer">Your marks are private to your account. You can update them as your performance changes.</p>
            </section>
            <section className="panel adaptive-plan-panel">
              <div className="eyebrow dark">YOUR PERSONAL STUDY PRIORITIES</div>
              <h2>{weakestArea ? 'Your current priority is ' + weakestArea.area : 'Start by adding your previous marks'}</h2>
              <p>{weakestArea ? 'The learning plan ranks skills using your previous marks and recorded practice results. Lower results receive more practice time; new results continuously update this recommendation.' : 'Add any previous skill marks above, then complete short practice activities. ISOMO will use both sources to build a more useful study plan.'}</p>
              <div className="adaptive-priority-list">
                {adaptiveAreas.map((item,index)=><div className="adaptive-priority-row" key={item.area}>
                  <div><strong>{index+1}. {item.area}</strong><small>{item.prior ? 'Previous mark: '+item.prior+'/160' : 'No previous mark'} · {item.practice ? 'Practice average: '+Math.round(item.practice)+'%' : 'No practice result yet'}</small></div>
                  <span>{item.score===null?'Awaiting results':Math.round(item.score)+'/100'}</span>
                  <div className="mini-track"><span style={{width:(item.score===null?0:item.score)+'%'}}/></div>
                </div>)}
              </div>
              {weakestArea && <button className="btn primary" onClick={()=>{const first=skills.find(s=>s.area===weakestArea.area);if(first)startSkill(first);}}>Start with {weakestArea.area} <ArrowRight size={15}/></button>}
            </section>
            {adaptiveAreas.map(({area}) => <section key={area}>
              <div className="area-heading">
                <h2>{area}</h2>
                <span>{area==='Reading'?'Comprehension · Vocabulary · Accuracy':area==='Listening'?'Understanding · Detail · Interaction':area==='Writing'?'Ideas · Organisation · Language control':'Fluency · Clarity · Pronunciation'}</span>
                {adaptiveAreas.findIndex(x=>x.area===area)===0 && adaptiveAreas.find(x=>x.area===area)?.evidence>0 && <span className="adaptive-focus-tag">Priority skill</span>}
              </div>
              <div className="skill-cards">
                {skills.filter(s=>s.area===area).sort((x,y)=>(Number(progress[x.id]||0)||0)-(Number(progress[y.id]||0)||0)).map(s=>(
                  <SkillCard key={s.id} s={s} progress={progress[s.id]||0} onClick={()=>startSkill(s)}/>
                ))}
              </div>
            </section>)}
          </div>
        )}
        {!isTeacher && !guestMode && tab === 'Practice' && active && (
          <div className="page narrow">
            <button className="back-link" onClick={() => go('Skill practice')}>
              ← All skills
            </button>
            <div className="practice-head">
              <div className="practice-icon">
                <active.icon size={22} />
              </div>
              <div>
                <div className="eyebrow dark">
                  {active.area.toUpperCase()} PRACTICE
                </div>
                <h1>{active.title}</h1>
                <p>{active.desc}</p>
              </div>
              <span className="time-chip">
                <Clock3 size={14} />
                {active.time}
              </span>
            </div>
            <div className="practice-card">
              <div className="task-label">YOUR TASK</div>
              <h2>{active.task}</h2>
              <div className="prompt-box">{active.prompt}</div>

              {active.id === 'read-select' ? (
                <div className="word-grid">
                  {active.options?.map((o, i) => (
                    <button
                      key={o}
                      className={
                        'word-option ' + (checked.includes(i) ? 'chosen' : '')
                      }
                      onClick={() =>
                        setChecked(c =>
                          c.includes(i) ? c.filter(x => x !== i) : [...c, i]
                        )
                      }
                    >
                      {o}
                      {checked.includes(i) && <CheckCircle2 size={15} />}
                    </button>
                  ))}
                </div>
              ) : active.options ? (
                <div className="option-list">
                  {active.options.map((o, i) => (
                    <button
                      key={o}
                      className={
                        'option ' + (answer === String(i) ? 'chosen' : '')
                      }
                      onClick={() => setAnswer(String(i))}
                    >
                      <span>{String.fromCharCode(65 + i)}</span>
                      {o}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <textarea
                    className="answer-box"
                    value={answer}
                    onChange={e => setAnswer(e.target.value)}
                    placeholder={
                      active.area === 'Writing'
                        ? 'Write your response here. Develop your ideas and use specific examples.'
                        : 'Type your spoken response here, or record your answer below.'
                    }
                  />
                  {active.area === 'Listening' &&
                    active.id === 'listen-type' && (
                      <button
                        className="audio-play"
                        onClick={() => speakText(active.sample || '')}
                      >
                        <Volume2 size={17} /> Play audio prompt
                      </button>
                    )}
                  {active.area === 'Speaking' && (
                    <div className="record-tools">
                      <button
                        className={'btn ' + (recording ? 'danger' : 'outline')}
                        onClick={recording ? stopRecording : startRecording}
                      >
                        {recording ? <Pause size={16} /> : <Mic size={16} />}{' '}
                        {recording ? 'Stop recording' : 'Record spoken answer'}
                      </button>
                      {audioUrl && (
                        <span className="record-ready">
                          <CheckCircle2 size={15} /> Recording ready
                        </span>
                      )}
                    </div>
                  )}
                </>
              )}
              {active.sample && active.id === 'read-complete' && (
                <p className="hint">
                  Tip: identify word endings and grammatical patterns before
                  typing.
                </p>
              )}
              <button
                className="btn primary submit-btn"
                disabled={busy || (!answer.trim() && !checked.length)}
                onClick={
                  audioUrl && active.area === 'Speaking'
                    ? scoreRecording
                    : submitSkill
                }
              >
                {busy ? 'Assessing your response…' : 'Submit for score'}{' '}
                <ArrowRight size={16} />
              </button>
            </div>
            {result && (
              <div className="result-card">
                <div className="result-top">
                  <div>
                    <div className="eyebrow dark">YOUR PRACTICE RESULT</div>
                    <h2>Skill score</h2>
                  </div>
                  <div className="score-circle">
                    <strong>{result.score}</strong>
                    <span>/ 100</span>
                  </div>
                </div>
                <div className="result-track">
                  <span style={{ width: result.score + '%' }} />
                </div>
                <p>{result.feedback}</p>
                <div className="feedback-grid">
                  <div>
                    <strong>
                      <CheckCircle2 size={15} /> What went well
                    </strong>
                    {(result.strengths || []).map(x => (
                      <p key={x}>{x}</p>
                    ))}
                  </div>
                  <div>
                    <strong>
                      <Target size={15} /> What to improve
                    </strong>
                    {(result.improvements || []).map(x => (
                      <p key={x}>{x}</p>
                    ))}
                  </div>
                </div>
                <button
                  className="btn primary"
                  onClick={() => {
                    setActive(null);
                    setResult(null);
                    go('Skill practice');
                  }}
                >
                  Continue to next skill <ArrowRight size={16} />
                </button>
                <p className="score-disclaimer">
                  Practice rubric estimate only — not an official DET score.
                </p>
              </div>
            )}
          </div>
        )}
        {user && !guestMode && tab === 'Cohort chat' && <CohortChat user={{...user, cohort}} isTeacher={isTeacher} />}
        {!isTeacher && !guestMode && tab === 'Home' && (
          <section className="page">
            <div className="panel teacher-panel">
              <div className="eyebrow dark">COHORT COMMUNITY</div>
              <h2>Your cohort’s Google Chat group</h2>
              <p>Join the optional discussion space for your cohort. Each cohort has its own group so conversations stay within the same cohort.</p>
              {String(cohort || '').toLowerCase().includes('cohort iv') || String(cohort || '').toLowerCase() === 'cohort 4' ? (
                <a className="btn primary" href="https://chat.google.com/app/chat/AAQA4knjV9o" target="_blank" rel="noreferrer">Join Cohort IV on Google Chat <ExternalLink size={15}/></a>
              ) : String(cohort || '').toLowerCase().includes('cohort v') || String(cohort || '').toLowerCase() === 'cohort 5' ? (
                <a className="btn primary" href="https://chat.google.com/app/chat/AAQAL5tQD2k" target="_blank" rel="noreferrer">Join Cohort V on Google Chat <ExternalLink size={15}/></a>
              ) : (
                <p className="score-disclaimer">{cohort ? 'The Google Chat invitation for ' + cohort + ' has not been added yet. Your cohort group will appear here when its link is available.' : 'Select your cohort in your profile to see its group invitation.'}</p>
              )}
              <p className="score-disclaimer">Joining is optional. Please use your assigned cohort’s group only.</p>
            </div>
          </section>
        )}
        {!isTeacher && tab === 'Learning library' && (
          <div className="page">
            <div className="page-intro">
              <div className="eyebrow dark">CURATED LEARNING COLLECTION</div>
              <h1>Bring English into every day.</h1>
              <p>
                Use authentic public resources to build vocabulary, understand
                different accents and develop ideas worth sharing.
              </p>
            </div>
            <div className="library-feature">
              <div className="library-feature-icon">
                <GraduationCap size={34} />
              </div>
              <div>
                <div className="eyebrow">A SMARTER STUDY ROUTINE</div>
                <h2>Read. Listen. Reflect. Respond.</h2>
                <p>
                  Follow Isomo's learning cycle: read an article, engage with related audio or video, read a second perspective, write a reflection, and discuss your ideas with peers.
                </p>
              </div>
            </div>
            {user && assignedMaterials.length > 0 && <div className="panel teacher-panel"><div className="eyebrow dark">ASSIGNED BY YOUR TEACHER</div><h2>Your learning assignments</h2><div className="resource-grid">{assignedMaterials.map((m: any) => <a key={m.id} className="resource-card" href={m.url} target="_blank" rel="noreferrer" onClick={() => api.post('/api/activity', { activityType: 'resource_opened', details: 'Assigned: ' + m.title }).catch(() => {})}><span className="resource-kind">{m.cohort}</span><strong>{m.title}</strong><p>{m.description}</p><span className="resource-open">Open assigned material <ExternalLink size={14}/></span></a>)}</div></div>}
            <div className="lesson-pathway"><div className="eyebrow dark">ISOMO IN-APP LEARNING LIBRARY</div><h2>Study the lesson without leaving ISOMO.</h2><p>These original learning notes, examples and practice activities are organised around DET task types and transferable academic English skills. Source references are credited in each lesson.</p><div className="lesson-steps"><span>1 · Read the lesson</span><span>2 · Study the example</span><span>3 · Complete the practice</span><span>4 · Apply the skill in Mock Test</span></div></div>
            <div className="resource-grid">
              {internalLessons.map(lesson => (
                <Fragment key={lesson.id}>
                  <button type="button" className="resource-card internal-resource-card" onClick={() => { setSelectedLesson(current => current?.id === lesson.id ? null : lesson); api.post('/api/activity', { activityType: 'resource_opened', details: lesson.name }).catch(() => {}); }}>
                    <span className="resource-kind">{lesson.kind}</span>
                    <strong>{lesson.name}</strong>
                    <p>{lesson.detail}</p>
                    <span className="resource-open">Study inside ISOMO <ArrowRight size={14} /></span>
                  </button>
                    {selectedLesson?.id === lesson.id && <section ref={selectedLessonRef} className="panel internal-lesson-view internal-lesson-inline">
              <div className="internal-lesson-heading"><div><div className="eyebrow dark">IN-APP LESSON</div><h2>{selectedLesson.name}</h2></div><button className="btn outline" type="button" onClick={() => setSelectedLesson(null)}>Close lesson</button></div>
              {[...(selectedLesson.images || []), ...(selectedLesson.image ? [selectedLesson.image] : [])].map((image: any, imageIndex: number) => <figure className={`internal-lesson-image ${image.isBrand ? 'isomo-brand-image' : ''}`} key={image.src}><img src={image.src} alt={image.alt} loading="lazy" /><figcaption>{image.caption}<span>{image.credit} · <a href={image.sourceUrl} target="_blank" rel="noreferrer">View original source</a></span></figcaption></figure>)}
              {selectedLesson.sections.map((section: any, index: number) => <article className="internal-lesson-section" key={index}>
                <h3>{section.heading}</h3>
                {section.text && section.text.split('\n\n').map((paragraph: string, pIndex: number) => <p key={pIndex}>{paragraph}</p>)}
                {section.bullets && <ul>{section.bullets.map((item: string, itemIndex: number) => <li key={itemIndex}>{item}</li>)}</ul>}
              </article>)}
              <div className="internal-source-note"><strong>Source acknowledgement</strong><p>{selectedLesson.source}</p></div>
              <div className="lesson-completion-panel">
                {progress._lessons_studied?.[selectedLesson.id] ? <p className="lesson-complete-message"><CheckCircle2 size={16}/> Teaching material studied · assessment unlocked</p> : <p>Before attempting the related assessment, study this material and confirm that you have completed it.</p>}
                <button className="btn primary" type="button" onClick={() => markLessonStudied(selectedLesson.id)}>{progress._lessons_studied?.[selectedLesson.id] ? 'Review and confirm lesson' : 'I have studied this material — unlock assessment'}</button>
                {lessonPendingSkill && lessonForSkill[lessonPendingSkill.id] === selectedLesson.id && <p className="lesson-next-step">Your selected assessment, {lessonPendingSkill.title}, will open after you confirm.</p>}
              </div>
              <button className="btn outline" type="button" onClick={() => { setSelectedLesson(null); setTab('Mock test'); }}>Go to full mock test</button>
                    </section>}
                </Fragment>
              ))}
            </div>

            {selectedVideo && user && !isTeacher && !guestMode && <StudySubmission key={selectedVideo.url} user={user} cohort={cohort} resourceTitle={selectedVideo.name} resourceUrl={selectedVideo.url} onSubmitted={() => setNotice('Your screenshot submission has reached the teacher dashboard.')} />}

            {history.length > 0 && <div className="panel results-main" style={{marginTop:20}}><div className="eyebrow dark">PAST PRACTICE REPORTS</div><h3>Download a report for each practice</h3><div className="subscore-list">{history.map((item: any, index: number) => <div className="subscore" key={item.id || item.date || index}><span>{String(item.stage || 'Mock practice').toUpperCase()} · {new Date(item.date || Date.now()).toLocaleDateString()}</span><strong>{item.overall ?? '—'} / 160</strong><button className="btn outline" onClick={() => downloadPracticePdf('Mock practice score report', item)}>Download PDF</button></div>)}</div></div>}
            <div className="note-box">
              <strong>Use resources actively</strong>
              <p>
                Do not only watch or read. Pause, summarise the main idea, note
                useful vocabulary and explain the content in your own words. All
                practice prompts in this app are original and are not live or
                leaked DET questions.
              </p>
            </div>
          </div>
        )}
        {!isTeacher && !guestMode && tab === 'Mock test' && (
          <div className="page narrow">
            <div className="page-intro">
              <div className="eyebrow dark">
                FULL-LENGTH PRACTICE SIMULATION
              </div>
              <h1>Test your readiness.</h1>
              <p>
                A timed 45-minute adaptive practice session sampled from a 218-item original practice bank across reading, listening, writing and speaking.
              </p>
            </div>
            {!mock && !mockDone ? (
              <div className="mock-intro">
                <div className="mock-clock">
                  <Clock3 size={30} />
                  <strong>45:00</strong>
                  <span>MINUTES</span>
                </div>
                <h2>
                  One focused session. A clearer picture of your readiness.
                </h2>
                <div className="mock-facts">
                  <span>
                    <CheckCircle2 /> Mixed task types
                  </span>
                  <span>
                    <CheckCircle2 /> Difficulty adjusts
                  </span>
                  <span>
                    <CheckCircle2 /> Performance report
                  </span>
                </div>
                <p>
                  This is an original practice simulation inspired by the
                  current DET task families. It is not an official test, does
                  not reproduce the certified adaptive engine, and cannot
                  guarantee a particular score.
                </p>
                <div className="camera-prep-note">
                  <strong>Camera and testing environment check</strong>
                  <p>Before starting, choose a quiet, well-lit room, stay alone, remove notes, headphones and extra devices, and keep your face visible. Your browser camera will show a live local preview during the test. ISOMO does not record or upload this camera feed. The official DET also requires a secondary phone camera, room scan and ear scan; this practice page cannot perform those official checks.</p>
                  <a href="https://testcenter.zendesk.com/hc/en-us/articles/360052828331-Test-Policies-Rules-and-Requirements" target="_blank" rel="noreferrer">Read the official DET rules <ExternalLink size={13}/></a>
                </div>
                <div className="mastery-gate">{skills.every(s => (progress[s.id] || 0) >= 80) ? 'All skill modules have reached the 80% mastery benchmark. You are ready for a full mock.' : 'Recommended mastery pathway: aim for at least 80% in every skill module before relying on a full mock. You can still take a diagnostic mock at any time.'}</div>
                <button className="btn primary full" onClick={beginMock}>
                  Begin 45-minute mock <ArrowRight size={17} />
                </button>
              </div>
            ) : mock && currentMock ? (
              <div className="mock-live">
                <div className="camera-monitor">
                  <div className="camera-preview-frame">
                    <video ref={cameraPreviewRef} autoPlay muted playsInline aria-label="Live local camera preview" />
                  </div>
                  <div className="camera-preview-copy"><strong><span className="camera-live-dot" /> Camera active</strong><span>Local preview only · not recorded or uploaded</span><small>Keep your face clearly visible and stay in a quiet room.</small></div>
                </div>
                <div className="mock-live-top">
                  <span className="live-label">
                    <span className="live-dot" /> ADAPTIVE PRACTICE
                  </span>
                  <div className="timer">
                    <Clock3 size={17} />
                    {Math.floor(mockSeconds / 60)
                      .toString()
                      .padStart(2, '0')}
                    :{(mockSeconds % 60).toString().padStart(2, '0')}
                  </div>
                </div>
                <div className="mock-progress">                  <span
                    style={{
                      width: ((mockIndex + 1) / sessionItems.length) * 100 + '%',
                    }}
                  />
                </div>
                <div className="mock-meta">
                  <span>{currentMock.type}</span>
                  <span>{currentMock.area}</span>
                  <span>Difficulty {difficulty}/5</span>
                </div>
                <h2>{currentMock.q}</h2>
                {currentMock.source && (
                  <div className="question-source-note">
                    <span>{currentMock.source}</span>
                  </div>
                )}
                {currentMock.audio && (
                  <button
                    className="audio-play"
                    onClick={() => speakText(currentMock.audio)}
                  >
                    <Volume2 size={17} /> Play audio
                  </button>
                )}
                {currentMock.opts ? (
                  <div className="option-list">
                    {currentMock.opts.map((o, i) => (
                      <button
                        key={o}
                        className={
                          'option ' +
                          (currentMock.type === 'Read and Select'
                            ? mockSelected.includes(i)
                              ? 'chosen'
                              : ''
                            : mockAnswer === String(i)
                              ? 'chosen'
                              : '')
                        }
                        onClick={() =>
                          currentMock.type === 'Read and Select'
                            ? setMockSelected(a =>
                                a.includes(i)
                                  ? a.filter(x => x !== i)
                                  : [...a, i]
                              )
                            : setMockAnswer(String(i))
                        }
                      >
                        <span>{String.fromCharCode(65 + i)}</span>
                        {o}
                      </button>
                    ))}
                  </div>
                ) : (
                  <textarea
                    className="answer-box mock-answer"
                    value={mockAnswer}
                    onChange={e => setMockAnswer(e.target.value)}
                    placeholder={
                      currentMock.type === 'Listen and Type'
                        ? 'Type exactly what you hear…'
                        : 'Develop your response here…'
                    }
                  />
                )}
                <div className="mock-footer">
                  <span>
                    Question {mockIndex + 1} of {sessionItems.length}
                  </span>
                  <button
                    className="btn primary"
                    onClick={submitMock}
                    disabled={
                      busy || (!mockAnswer.trim() && !mockSelected.length)
                    }
                  >
                    {busy ? 'Assessing…' : 'Submit answer'}{' '}
                    <ArrowRight size={16} />
                  </button>
                </div>
                <button className="end-early" onClick={() => finishMock()}>
                  End practice and view current results
                </button>
              </div>
            ) : null}
          </div>
        )}

        {!isTeacher && !guestMode && tab === 'Results' && (
          <div className="page">
            <div className="page-intro">
              <div className="eyebrow dark">YOUR PERFORMANCE</div>
              <h1>Progress you can build on.</h1>
              <p>
                Review skill practice and mock results. Use your lowest area to
                guide your next study session.
              </p>
            </div>
            <div className="results-layout">
              <div className="panel results-main">
                <div className="panel-head">
                  <div>
                    <div className="eyebrow dark">LATEST PRACTICE ESTIMATE</div>
                    <h3>
                      {history.length
                        ? 'Mock test result'
                        : 'Your score report'}
                    </h3>
                  </div>
                  <span className="estimate-pill">ESTIMATED</span>
                </div>
                {history.length ? (
                  <>
                    <div className="overall-score">
                      <strong>{history[0].overall}</strong>
                      <span>/ 160</span>
                      <p>
                        Practice estimate ·{' '}
                        {new Date(history[0].date).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="subscore-list">
                      {['reading', 'listening', 'writing', 'speaking'].map(
                        k => (
                          <div className="subscore" key={k}>
                            <span>{k[0].toUpperCase() + k.slice(1)}</span>
                            <div className="mini-track">
                              <span
                                style={{
                                  width: (history[0][k] / 160) * 100 + '%',
                                }}
                              />
                            </div>
                            <strong>{history[0][k]}</strong>
                          </div>
                        )
                      )}
                    </div>
                  </>
                ) : (
                  <div className="empty-state">
                    <BarChart3 size={34} />
                    <h3>No mock results yet</h3>
                    <p>
                      Take the 45-minute adaptive practice simulation to receive
                      your first report.
                    </p>
                    <button className="btn primary" onClick={beginMock}>
                      Start mock test
                    </button>
                  </div>
                )}
              </div>
              <div className="panel results-main">
                <div className="eyebrow dark">SKILL MASTERY</div>
                <h3>Practice scores</h3>
                <div className="subscore-list">
                  {skills.map(s => (
                    <div className="subscore" key={s.id}>
                      <span>{s.title}</span>
                      <div className="mini-track">
                        <span style={{ width: (progress[s.id] || 0) + '%' }} />
                      </div>
                      <strong>{progress[s.id] || 0}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="note-box">
              <strong>Understanding your results</strong>
              <p>
                DET reports an overall score, four individual subscores and integrated subscores on a 10–160 scale. ISOMO practice diagnostics use classroom rubrics and AI-assisted feedback; they are not psychometrically equated to the official DET scoring engine. Calibration against official results requires a representative, consented set of paired practice and official results. Only an official DET result establishes a certified score.
              </p>
            </div>
          </div>
        )}
        {exitPromptOpen && <div className="app-exit-overlay" role="presentation" onClick={() => setExitPromptOpen(false)}>
          <section className="app-exit-dialog" role="dialog" aria-modal="true" aria-labelledby="app-exit-title" onClick={event => event.stopPropagation()}>
            <div className="app-exit-icon"><Home size={25} /></div>
            <h2 id="app-exit-title">Would you like to leave ISOMO Prep Center?</h2>
            <p>Thank you for showing up today, {user?.name?.split(' ')[0] || 'scholar'} — your visit has made an impact. Every return builds your confidence and keeps your goals within reach. Come back tomorrow to keep your learning streak alive. You can stay here or return to the home page.</p>
            <button className="btn primary full" type="button" onClick={() => setExitPromptOpen(false)}>Stay in the app</button>
            <button className="btn outline full" type="button" onClick={returnHomeFromExitPrompt}><Home size={16} /> Go to home page</button>
            <button className="app-exit-leave" type="button" onClick={confirmAppExit}>Yes, leave the app</button>
          </section>
        </div>}
        {settingsOpen && <AppSettings themePreference={themePreference} setThemePreference={setThemePreference} onClose={() => setSettingsOpen(false)} />}
        <FloatingFocusMusic/><footer className="footer">
          <span>ISOMO ACADEMY · PREP CENTER</span>
          <span>Learn with purpose. Lead with confidence.</span>
          <a
            href="https://www.isomo-rw.com/isomo-academy/"
            target="_blank"
            rel="noreferrer"
          >
            About Isomo <ExternalLink size={12} />
          </a>
        </footer>
      </main>
    </div>
  );
}
function SkillCard({
  s,
  progress,
  onClick,
}: {
  s: Skill;
  progress: number;
  onClick: () => void;
}) {
  return (
    <button className="skill-card" onClick={onClick}>
      <div className={'skill-icon ' + s.area.toLowerCase()}>
        <s.icon size={20} />
      </div>
      <div className="skill-card-top">
        <span>{s.area}</span>
        <span>{s.time}</span>
      </div>
      <strong>{s.title}</strong>
      <p>{s.desc}</p>
      <div className="skill-card-bottom">
        <div className="mini-track">
          <span style={{ width: progress + '%' }} />
        </div>
        <small>{progress ? progress + '% best score' : 'Not attempted'}</small>
        <ArrowRight size={16} />
      </div>
    </button>
  );
}
export default App;

```


---

## FILE: `src/AppSettings.css`

```css
/* Generated using AppDeploy UI skill */
.app-settings-backdrop{position:fixed;inset:0;z-index:14000;display:flex;justify-content:flex-end;background:#0d1d2b66;backdrop-filter:blur(3px)}
.app-settings-panel{width:min(440px,100vw);height:100%;display:flex;flex-direction:column;background:var(--surface,#fff);color:var(--ink,#203849);box-shadow:-18px 0 50px #071b2b30;animation:settings-in .2s ease-out}
@keyframes settings-in{from{transform:translateX(22px);opacity:.7}to{transform:translateX(0);opacity:1}}
.app-settings-header{display:flex;align-items:center;justify-content:space-between;padding:20px 22px;border-bottom:1px solid var(--line,#e5eaed)}
.app-settings-header>div{display:flex;align-items:center;gap:12px}
.app-settings-icon{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:#eaf1ed;color:#386c58}
.app-settings-header strong,.app-settings-header small{display:block}
.app-settings-header strong{font-size:17px}.app-settings-header small{margin-top:3px;color:var(--muted,#82909a);font-size:11px}
.app-settings-header>button{border:0;background:transparent;color:var(--muted,#82909a);padding:8px}
.app-settings-content{flex:1;overflow:auto;padding:8px 22px 20px}
.app-settings-section{padding:17px 0;border-bottom:1px solid var(--line,#e9edef)}
.app-settings-section h3{display:flex;align-items:center;gap:8px;margin:0;color:var(--ink,#294555);font-size:13px}
.app-settings-section>p{margin:6px 0 12px;color:var(--muted,#82909a);font-size:11px}
.app-settings-choice-row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}
.app-settings-choice-row button{display:flex;align-items:center;justify-content:center;gap:7px;padding:11px 5px;border:1px solid var(--line,#e1e8eb);border-radius:10px;background:var(--surface,#fff);color:var(--ink,#526777);font-size:11px}
.app-settings-choice-row button.selected{border-color:#6c9b83;background:#edf5f0;color:#286348;font-weight:800}
.app-settings-field{display:flex;justify-content:space-between;align-items:center;gap:15px;margin-top:12px;color:var(--ink,#465d6d);font-size:12px}
.app-settings-field select{min-width:145px;padding:9px 10px;border:1px solid var(--line,#dce4e8);border-radius:9px;background:var(--surface,#fff);color:var(--ink,#344b5b)}
.app-settings-toggle{display:flex;align-items:center;justify-content:space-between;gap:15px;margin-top:14px}
.app-settings-toggle strong,.app-settings-toggle small{display:block}
.app-settings-toggle strong{color:var(--ink,#344b5b);font-size:12px}.app-settings-toggle small{margin-top:3px;color:var(--muted,#82909a);font-size:10px}
.app-settings-toggle input{width:18px;height:18px;accent-color:#3b8064}
.app-settings-action{display:flex;align-items:center;gap:8px;margin-top:13px;padding:10px 12px;border:1px solid #dce8e1;border-radius:9px;background:#f3f8f5;color:#32664f;font-size:11px;font-weight:800}
.app-settings-note{display:flex;align-items:flex-start;gap:9px;margin-top:11px;padding:11px;border-radius:10px;background:var(--soft,#f5f7f8);color:var(--muted,#71828c);font-size:10px;line-height:1.55}
.app-settings-footer{display:flex;justify-content:space-between;gap:10px;padding:15px 22px;border-top:1px solid var(--line,#e5eaed);background:var(--surface,#fff)}
.app-settings-reset,.app-settings-done{display:flex;align-items:center;gap:7px;padding:10px 13px;border-radius:9px;font-size:11px;font-weight:800}
.app-settings-reset{border:1px solid var(--line,#e1e8eb);background:transparent;color:var(--muted,#72818b)}
.app-settings-done{border:0;background:#244e43;color:#fff}
:root[data-text-size="small"]{font-size:14px}:root[data-text-size="normal"]{font-size:16px}:root[data-text-size="large"]{font-size:18px}
:root[data-density="compact"] .card,:root[data-density="compact"] .panel,:root[data-density="compact"] .program-launch-card{padding:14px}
:root[data-reduce-motion="true"] *,:root[data-reduce-motion="true"] *::before,:root[data-reduce-motion="true"] *::after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}
:root[data-high-contrast="true"]{--muted:#4d5d65;--line:#aab8bd}
@media(max-width:480px){.app-settings-header,.app-settings-footer{padding-left:16px;padding-right:16px}.app-settings-content{padding-left:16px;padding-right:16px}}

.isomo-google-translate{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.translate-status{display:block;margin-top:8px;color:var(--muted,#819098);font-size:10px;line-height:1.5}
body{top:0!important}.goog-te-banner-frame{display:none!important}#goog-gt-tt,.goog-te-balloon-frame{display:none!important}

```


---

## FILE: `src/AppSettings.tsx`

```tsx
import { useEffect, useState } from 'react';
import { Settings, X, Sun, Moon, Monitor, Type, Layout, Accessibility, Volume2, Music2, RotateCcw, Eye, Languages } from 'lucide-react';
import './AppSettings.css';

type Theme = 'default' | 'light' | 'dark';
type AppLanguage = 'en'|'rw'|'sw'|'fr'|'es'|'zh-CN';
type Props = { themePreference: Theme; setThemePreference: (value: Theme) => void; onClose: () => void };
const languageOptions: {code:AppLanguage;label:string;native:string;flag:string}[] = [
 {code:'en',label:'English',native:'English',flag:'🇬🇧'},
 {code:'rw',label:'Kinyarwanda',native:'Ikinyarwanda',flag:'🇷🇼'},
 {code:'sw',label:'Swahili',native:'Kiswahili',flag:'🌍'},
 {code:'fr',label:'French',native:'Français',flag:'🇫🇷'},
 {code:'es',label:'Spanish',native:'Español',flag:'🇪🇸'},
 {code:'zh-CN',label:'Chinese',native:'中文',flag:'🇨🇳'},
];
declare global { interface Window { googleTranslateElementInit?: () => void; google?: any; } }
export default function AppSettings({ themePreference, setThemePreference, onClose }: Props) {
  const [textSize, setTextSize] = useState(() => localStorage.getItem('isomo_text_size') || 'normal');
  const [density, setDensity] = useState(() => localStorage.getItem('isomo_density') || 'comfortable');
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('isomo_reduce_motion') === 'true');
  const [highContrast, setHighContrast] = useState(() => localStorage.getItem('isomo_high_contrast') === 'true');
  const [soundEffects, setSoundEffects] = useState(() => localStorage.getItem('isomo_sound_effects') !== 'false');
  const [appLanguage, setAppLanguage] = useState<AppLanguage>(() => (localStorage.getItem('isomo_app_language') as AppLanguage)||'en');
  const [translateReady,setTranslateReady]=useState(false);
  useEffect(() => {
    document.documentElement.dataset.textSize = textSize;
    document.documentElement.dataset.density = density;
    document.documentElement.dataset.reduceMotion = String(reduceMotion);
    document.documentElement.dataset.highContrast = String(highContrast);
    try {
      localStorage.setItem('isomo_text_size', textSize);localStorage.setItem('isomo_density', density);
      localStorage.setItem('isomo_reduce_motion', String(reduceMotion));localStorage.setItem('isomo_high_contrast', String(highContrast));
      localStorage.setItem('isomo_sound_effects', String(soundEffects));
    } catch {}
  }, [textSize, density, reduceMotion, highContrast, soundEffects]);
  useEffect(()=>{
    const init=()=>{if(!window.google?.translate?.TranslateElement)return;new window.google.translate.TranslateElement({pageLanguage:'en',includedLanguages:'rw,sw,fr,es,zh-CN',autoDisplay:false,layout:window.google.translate.TranslateElement.InlineLayout.SIMPLE},'isomo-google-translate');setTranslateReady(true);const saved=localStorage.getItem('isomo_app_language')||'en';if(saved!=='en')window.setTimeout(()=>{const combo=document.querySelector<HTMLSelectElement>('.goog-te-combo');if(combo){combo.value=saved;combo.dispatchEvent(new Event('change'));}},900);};
    window.googleTranslateElementInit=init;
    if(window.google?.translate?.TranslateElement){init();return;}
    let script=document.querySelector<HTMLScriptElement>('script[data-isomo-translate]');
    if(!script){script=document.createElement('script');script.src='https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';script.async=true;script.dataset.isomoTranslate='true';document.head.appendChild(script);}
    else script.addEventListener('load',init);
    return()=>{if(script)script.removeEventListener('load',init);};
  },[]);
  const changeLanguage=(code:AppLanguage)=>{
    setAppLanguage(code);try{localStorage.setItem('isomo_app_language',code);}catch{}
    const apply=()=>{const combo=document.querySelector<HTMLSelectElement>('.goog-te-combo');if(combo){combo.value=code==='en'?'':code;combo.dispatchEvent(new Event('change'));}};
    apply();window.setTimeout(apply,500);window.setTimeout(apply,1400);
  };
  const reset = () => {setThemePreference('default');setTextSize('normal');setDensity('comfortable');setReduceMotion(false);setHighContrast(false);setSoundEffects(true);changeLanguage('en');};
  const openMusic = () => { document.dispatchEvent(new Event('isomo-open-focus-music')); onClose(); };
  return <div className="app-settings-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="app-settings-panel" role="dialog" aria-modal="true" aria-label="App settings">
      <header className="app-settings-header"><div><span className="app-settings-icon"><Settings size={19}/></span><span><strong>Settings</strong><small>Make ISOMO feel right for you</small></span></div><button onClick={onClose} aria-label="Close settings"><X size={19}/></button></header>
      <div className="app-settings-content">
        <section className="app-settings-section"><h3><Languages size={16}/> App language</h3><p>Translate the app interface and visible learning content. Translation quality may vary; specialist study content should be checked against trusted references.</p>
          <label className="app-settings-field"><span>Display language</span><select value={appLanguage} onChange={e=>changeLanguage(e.target.value as AppLanguage)}>{languageOptions.map(l=><option key={l.code} value={l.code}>{l.flag} {l.label} · {l.native}</option>)}</select></label>
          <div id="isomo-google-translate" className="isomo-google-translate" aria-live="polite"></div><small className="translate-status">{translateReady?'Translation service ready.':'Connecting translation service…'} English is the original app language.</small>
        </section>
        <section className="app-settings-section"><h3><Sun size={16}/> Appearance</h3><p>Choose the look that feels most comfortable.</p><div className="app-settings-choice-row"><button className={themePreference==='default'?'selected':''} onClick={()=>setThemePreference('default')}><Monitor size={17}/>System</button><button className={themePreference==='light'?'selected':''} onClick={()=>setThemePreference('light')}><Sun size={17}/>Light</button><button className={themePreference==='dark'?'selected':''} onClick={()=>setThemePreference('dark')}><Moon size={17}/>Dark</button></div></section>
        <section className="app-settings-section"><h3><Type size={16}/> Reading comfort</h3><label className="app-settings-field"><span>Text size</span><select value={textSize} onChange={e=>setTextSize(e.target.value)}><option value="small">Small</option><option value="normal">Normal</option><option value="large">Large</option></select></label><label className="app-settings-field"><span>Page spacing</span><select value={density} onChange={e=>setDensity(e.target.value)}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label></section>
        <section className="app-settings-section"><h3><Accessibility size={16}/> Accessibility</h3><label className="app-settings-toggle"><span><strong>Reduce motion</strong><small>Limit animations and transitions.</small></span><input type="checkbox" checked={reduceMotion} onChange={e=>setReduceMotion(e.target.checked)}/></label><label className="app-settings-toggle"><span><strong>Higher contrast</strong><small>Strengthen text and interface contrast.</small></span><input type="checkbox" checked={highContrast} onChange={e=>setHighContrast(e.target.checked)}/></label></section>
        <section className="app-settings-section"><h3><Volume2 size={16}/> Sound & focus</h3><label className="app-settings-toggle"><span><strong>Sound effects</strong><small>Preference for app interface sounds where supported.</small></span><input type="checkbox" checked={soundEffects} onChange={e=>setSoundEffects(e.target.checked)}/></label><button className="app-settings-action" onClick={openMusic}><Music2 size={16}/> Open Focus Music library</button></section>
        <section className="app-settings-section"><h3><Layout size={16}/> Workspace</h3><div className="app-settings-note"><Eye size={16}/><span>Compact spacing reduces the amount of space used by cards and sections. Your choice is saved on this device.</span></div></section>
      </div>
      <footer className="app-settings-footer"><button className="app-settings-reset" onClick={reset}><RotateCcw size={15}/> Reset settings</button><button className="app-settings-done" onClick={onClose}>Done</button></footer>
    </section>
  </div>;
}

```


---

## FILE: `src/CandyMatch.tsx`

```tsx
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, RotateCcw, Volume2, VolumeX, Pause, Play, HelpCircle, X, Sparkles, Trophy } from 'lucide-react';

type Tile={id:number;kind:number;special?:'row'|'column'|'bomb'};
const ICONS=['🍓','🍋','🍇','🍊','🍏','🫐'];
const COLORS=['#ff7193','#ffd34e','#b28aff','#ff9b55','#8edb70','#72c8ff'];
const N=8, TARGETS=[900,1500,2200,3000,4000,5200];
const makeTile=(id:number):Tile=>({id,kind:Math.floor(Math.random()*ICONS.length)});
const findMatches=(b:Tile[][])=>{
 const found=new Set<string>();
 for(let r=0;r<N;r++){let start=0;while(start<N){let end=start+1;while(end<N&&b[r][end].kind===b[r][start].kind)end++;if(end-start>=3)for(let c=start;c<end;c++)found.add(r+','+c);start=end;}}
 for(let c=0;c<N;c++){let start=0;while(start<N){let end=start+1;while(end<N&&b[end][c].kind===b[start][c].kind)end++;if(end-start>=3)for(let r=start;r<end;r++)found.add(r+','+c);start=end;}}
 return found;
};
const hasMove=(b:Tile[][])=>{for(let r=0;r<N;r++)for(let c=0;c<N;c++)for(const [dr,dc] of [[0,1],[1,0]]){const rr=r+dr,cc=c+dc;if(rr>=N||cc>=N)continue;const cp=b.map(row=>row.slice());[cp[r][c],cp[rr][cc]]=[cp[rr][cc],cp[r][c]];if(findMatches(cp).size)return true;}return false;};
const freshBoard=()=>{let b:Tile[][],id=0,tries=0;do{b=Array.from({length:N},()=>Array.from({length:N},()=>makeTile(id++)));tries++;}while((findMatches(b).size||!hasMove(b))&&tries<200);return b;};
export default function CandyMatch({onBack}:{onBack:()=>void}){
 const [board,setBoard]=useState<Tile[][]>(()=>freshBoard()),[score,setScore]=useState(0),[moves,setMoves]=useState(30),[level,setLevel]=useState(1),[target,setTarget]=useState(TARGETS[0]),[selected,setSelected]=useState<[number,number]|null>(null),[busy,setBusy]=useState(false),[paused,setPaused]=useState(false),[over,setOver]=useState(false),[won,setWon]=useState(false),[sound,setSound]=useState(true),[help,setHelp]=useState(false),[notice,setNotice]=useState('Swap two neighbouring sweets to match three or more.'),[clearing,setClearing]=useState<string[]>([]),[combo,setCombo]=useState(0);
 const idRef=useRef(100),touchRef=useRef<{r:number;c:number;x:number;y:number}|null>(null),audioRef=useRef<AudioContext|null>(null),busyRef=useRef(false);
 const css={'--candy-bg':'#211044','--candy-panel':'#32165d','--candy-accent':'#ffdc67','--candy-line':'#68449a'} as CSSProperties;
 const feedback=useCallback((clear=false)=>{if(typeof navigator!=='undefined'&&'vibrate'in navigator)navigator.vibrate(clear?[18,24,45]:10);if(!sound)return;try{const AC=window.AudioContext||(window as any).webkitAudioContext;const ctx=audioRef.current??new AC();audioRef.current=ctx;[clear?660:440,clear?880:550].forEach((hz,i)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(.0001,ctx.currentTime+i*.045);g.gain.exponentialRampToValueAtTime(clear?.045:.025,ctx.currentTime+i*.045+.01);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+i*.045+.12);o.connect(g);g.connect(ctx.destination);o.start(ctx.currentTime+i*.045);o.stop(ctx.currentTime+i*.045+.13);});}catch{}},[sound]);
 const cascade=useCallback(async(initial:Tile[][],firstMatches:Set<string>)=>{
   busyRef.current=true;setBusy(true);let current=initial.map(r=>r.slice()),matches=firstMatches,total=0,chain=0;
   while(matches.size&&chain<12){
     chain++;total+=matches.size*(10+Math.max(0,chain-1)*5);setCombo(chain);setClearing([...matches]);feedback(true);
     await new Promise(res=>window.setTimeout(res,230));
     const removed=new Set(matches);
     for(let c=0;c<N;c++){let write=N-1;for(let r=N-1;r>=0;r--)if(!removed.has(r+','+c)){current[write][c]=current[r][c];write--;}for(let r=write;r>=0;r--)current[r][c]=makeTile(idRef.current++);}
     setBoard(current.map(r=>r.slice()));setClearing([]);await new Promise(res=>window.setTimeout(res,150));matches=findMatches(current);
   }
   setScore(s=>s+total);setCombo(0);
   if(!hasMove(current)){current=freshBoard();setBoard(current);setNotice('No moves left — the sweets have been reshuffled!');}
   busyRef.current=false;setBusy(false);
 },[feedback]);
 const swap=useCallback(async(a:[number,number],b:[number,number])=>{
   if(busyRef.current||paused||over)return;
   const [r1,c1]=a,[r2,c2]=b;if(Math.abs(r1-r2)+Math.abs(c1-c2)!==1)return;
   const next=board.map(row=>row.slice());[next[r1][c1],next[r2][c2]]=[next[r2][c2],next[r1][c1]];
   const matches=findMatches(next);
   if(!matches.size){setSelected(null);setNotice('Almost! Try a swap that makes a line of three.');feedback(false);return;}
   setBoard(next);setSelected(null);setMoves(v=>Math.max(0,v-1));setNotice('Sweet! Keep the chain going.');await cascade(next,matches);
 },[board,paused,over,cascade,feedback]);
 const tap=(r:number,c:number)=>{if(busy||paused||over)return;if(!selected){setSelected([r,c]);return;}const [sr,sc]=selected;if(sr===r&&sc===c){setSelected(null);return;}if(Math.abs(sr-r)+Math.abs(sc-c)===1)swap([sr,sc],[r,c]);else setSelected([r,c]);};
 const pointerDown=(e:ReactPointerEvent<HTMLButtonElement>,r:number,c:number)=>{touchRef.current={r,c,x:e.clientX,y:e.clientY};};
 const pointerUp=(e:ReactPointerEvent<HTMLButtonElement>,r:number,c:number)=>{const start=touchRef.current;touchRef.current=null;if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.max(Math.abs(dx),Math.abs(dy))>18){const rr=start.r+(Math.abs(dy)>Math.abs(dx)?Math.sign(dy):0),cc=start.c+(Math.abs(dx)>Math.abs(dy)?Math.sign(dx):0);if(rr>=0&&rr<N&&cc>=0&&cc<N)swap([start.r,start.c],[rr,cc]);}else tap(r,c);};
 const restart=()=>{setBoard(freshBoard());setScore(0);setMoves(30);setSelected(null);setBusy(false);busyRef.current=false;setOver(false);setWon(false);setCombo(0);setNotice('New round! Match three or more sweets.');};
 useEffect(()=>{if(over)return;if(score>=target){setWon(true);setOver(true);setNotice('Level complete! Sweet victory!');}else if(moves===0&&!busy){setOver(true);setWon(false);setNotice('Out of moves. Try again!');}},[score,target,moves,busy,over]);
 const nextLevel=()=>{const next=level+1;setLevel(next);setTarget(TARGETS[Math.min(next-1,TARGETS.length-1)]+(next>TARGETS.length?(next-TARGETS.length)*1000:0));setScore(0);setMoves(30);setBoard(freshBoard());setOver(false);setWon(false);setNotice('Level '+next+' — reach your target!');};
 const shuffle=()=>{if(busy||paused||over)return;setBoard(freshBoard());setSelected(null);setMoves(v=>Math.max(0,v-1));setNotice('Board shuffled. Find a new match!');};
 return <div className="page arcade-page"><style>{`
 .candy-game{max-width:850px;margin:0 auto;padding:clamp(13px,3vw,25px);border-radius:27px;color:#fff;background:radial-gradient(ellipse at 50% 0%,#6936a2 0%,#35165f 42%,#1a1037 100%);box-shadow:0 24px 65px #160b3260;border:1px solid #9865c5}
 .candy-game button{font:inherit}.candy-game button:focus-visible{outline:3px solid #ffe98a;outline-offset:3px}
 .candy-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.candy-title{font-weight:1000;letter-spacing:1px;font-size:clamp(23px,5vw,37px);text-shadow:0 3px 0 #8d3c9e,0 6px 18px #160b32}
 .candy-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0}.candy-stat{background:linear-gradient(180deg,#7141a2,#47226f);border:1px solid #a477cf;border-radius:15px;padding:9px;text-align:center;box-shadow:inset 0 2px #ffffff20}.candy-stat small{display:block;color:#e5cfff;font-weight:800;font-size:11px;letter-spacing:1px}.candy-stat b{font-size:clamp(20px,4vw,28px);font-weight:1000;color:#fff}
 .candy-progress{height:13px;border-radius:20px;background:#160d31;overflow:hidden;border:1px solid #9163bd}.candy-progress>span{display:block;height:100%;border-radius:20px;background:linear-gradient(90deg,#62e6db,#b5f66b,#ffe36d);transition:width .35s ease}
 .candy-board{width:min(94vw,510px);aspect-ratio:1;margin:16px auto;padding:7px;display:grid;grid-template-columns:repeat(8,1fr);gap:4px;border-radius:19px;background:linear-gradient(145deg,#f4c4ff,#a66ed6 45%,#6835a2);box-shadow:inset 0 3px 8px #fff9,0 13px 35px #110824aa;touch-action:pan-y;user-select:none}
 .candy-tile{min-width:0;min-height:0;border:0;border-radius:11px;display:grid;place-items:center;position:relative;background:linear-gradient(145deg,#ffffff24,#ffffff08);box-shadow:inset 0 1px 2px #ffffff35;cursor:pointer;padding:0;transition:transform .13s,filter .13s,background .13s}
 .candy-tile:active{transform:scale(.91)}.candy-tile.selected{background:#fff7;box-shadow:0 0 0 3px #fff,0 0 18px #ffe46b;transform:scale(1.06);z-index:1}
 .candy-tile span{font-size:clamp(21px,5.5vw,43px);line-height:1;filter:drop-shadow(0 3px 2px #27103b66);transition:transform .16s}.candy-tile.clearing span{animation:candy-pop .22s ease forwards}
 @keyframes candy-pop{50%{transform:scale(1.35) rotate(12deg);filter:brightness(1.8)}100%{transform:scale(.1);opacity:0}}
 .candy-control{border:1px solid #b58bd7;background:linear-gradient(180deg,#7545a5,#4c2875);color:white;border-radius:13px;padding:10px 13px;min-height:43px;font-weight:850;display:inline-flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;box-shadow:0 3px 0 #2b1449}
 .candy-control:disabled{opacity:.45;cursor:not-allowed}.candy-primary{background:linear-gradient(180deg,#ffe98b,#ffbd4b);color:#51275d;border-color:#fff0b0}
 .candy-note{min-height:26px;text-align:center;font-weight:750;color:#ffe9a8;margin:8px 0}.candy-actions{display:flex;justify-content:center;gap:9px;flex-wrap:wrap}
 .candy-overlay{position:absolute;inset:0;z-index:4;display:grid;place-items:center;text-align:center;padding:20px;border-radius:18px;background:#24103beF;backdrop-filter:blur(5px)}
 @media(max-width:480px){.candy-board{gap:3px;padding:5px;border-radius:14px}.candy-tile{border-radius:7px}.candy-stats{gap:5px}.candy-stat{padding:8px 4px}}
 @media(prefers-reduced-motion:reduce){.candy-game *, .candy-game *:before{animation:none!important;transition:none!important}}
 `}</style>
 <section className="candy-game">
  <div className="candy-head"><button className="candy-control" onClick={onBack}><ArrowLeft size={17}/> Arcade</button><div style={{textAlign:'center',flex:1,minWidth:180}}><div className="candy-title">🍬 SWEET MATCH 🍭</div><div style={{fontSize:12,color:'#ead4ff',fontWeight:800,letterSpacing:2}}>MATCH · BLAST · CELEBRATE</div></div><div style={{display:'flex',gap:7}}><button className="candy-control" onClick={()=>setSound(v=>!v)} aria-label="Toggle sound">{sound?<Volume2 size={17}/>:<VolumeX size={17}/>}</button><button className="candy-control" onClick={()=>setHelp(true)} aria-label="How to play"><HelpCircle size={17}/></button></div></div>
  <div className="candy-stats"><div className="candy-stat"><small>LEVEL</small><b>{level}</b></div><div className="candy-stat"><small>SCORE</small><b>{score.toLocaleString()}</b></div><div className="candy-stat"><small>MOVES</small><b>{moves}</b></div></div>
  <div style={{display:'flex',justifyContent:'space-between',fontSize:12,fontWeight:850,marginBottom:6,color:'#f3ddff'}}><span>LEVEL GOAL</span><span>{Math.min(score,target).toLocaleString()} / {target.toLocaleString()}</span></div><div className="candy-progress"><span style={{width:Math.min(100,score/target*100)+'%'}}/></div>
  <div style={{position:'relative'}}><div className="candy-board" role="grid" aria-label="Candy match game board">{board.map((row,r)=>row.map((tile,c)=><button key={tile.id} role="gridcell" aria-label={ICONS[tile.kind]+' at row '+(r+1)+', column '+(c+1)} className={'candy-tile '+(selected?.[0]===r&&selected?.[1]===c?'selected':'')+(clearing.includes(r+','+c)?' clearing':'')} onPointerDown={e=>pointerDown(e,r,c)} onPointerUp={e=>pointerUp(e,r,c)} onPointerCancel={()=>{touchRef.current=null;}} disabled={busy||paused||over}><span>{ICONS[tile.kind]}</span></button>))}</div>
  {(paused||over)&&<div className="candy-overlay"><div><div style={{fontSize:48,marginBottom:8}}>{won?'🏆':paused?'⏸️':'🍬'}</div><h2 style={{fontSize:27,margin:'0 0 8px'}}>{won?'Level complete!':paused?'Game paused':'Round over'}</h2><p style={{color:'#ecdafa'}}>{won?'You reached '+target.toLocaleString()+' points!':paused?'Take a break — your sweets are waiting.':'You scored '+score.toLocaleString()+' points.'}</p><button className="candy-control candy-primary" onClick={won?nextLevel:paused?()=>setPaused(false):restart}>{won?'Next level':paused?'Resume':'Play again'}</button></div></div>}</div>
  <div className="candy-note" aria-live="polite">{combo>1?'✨ '+combo+'× SWEET COMBO! ✨':notice}</div>
  <div className="candy-actions"><button className="candy-control" onClick={()=>setPaused(v=>!v)} disabled={over}>{paused?<Play size={17}/>:<Pause size={17}/>} {paused?'Resume':'Pause'}</button><button className="candy-control" onClick={shuffle} disabled={busy||paused||over}>🔀 Shuffle · 1 move</button><button className="candy-control" onClick={restart}><RotateCcw size={17}/> Restart</button></div>
  <div style={{textAlign:'center',fontSize:12,color:'#dfc7f5',marginTop:15}}>Swipe a sweet toward a neighbour, or tap two adjacent sweets. Match 3 or more to score!</div>
 </section>
 {help&&<div role="dialog" aria-modal="true" aria-labelledby="candy-help" style={{position:'fixed',inset:0,zIndex:1000,background:'#090515cc',display:'grid',placeItems:'center',padding:18}} onPointerDown={e=>{if(e.target===e.currentTarget)setHelp(false);}}><div style={{maxWidth:420,width:'100%',background:'#32165d',color:'white',border:'1px solid #a477cf',borderRadius:20,padding:22}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><h2 id="candy-help">How to play</h2><button className="candy-control" onClick={()=>setHelp(false)}><X size={18}/></button></div><p>Swap two neighbouring sweets to make a horizontal or vertical line of at least three matching symbols.</p><ul style={{lineHeight:1.8}}><li>Every valid swap uses one move.</li><li>Longer matches and chain reactions earn more points.</li><li>Reach the level goal before you run out of moves.</li><li>Use Shuffle if you want a fresh board (costs one move).</li></ul><button className="candy-control candy-primary" style={{width:'100%'}} onClick={()=>setHelp(false)}>Let's play!</button></div></div>}
 </div>;
}

```


---

## FILE: `src/CohortChat.tsx`

```tsx
import { useCallback, useEffect, useState } from 'react';
import { api } from './lib';
import { Send, RefreshCw, MessageCircle, Eye } from 'lucide-react';

const cohorts = ['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'];

export default function CohortChat({ user, isTeacher }: { user:any; isTeacher:boolean }) {
  const [cohort,setCohort] = useState(String(user?.cohort || ''));
  const [messages,setMessages] = useState<any[]>([]);
  const [draft,setDraft] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const load = useCallback(async () => {
    try {
      const suffix = isTeacher && cohort ? '?cohort='+encodeURIComponent(cohort) : '';
      const {data} = await api.get('/api/chat/messages'+suffix);
      setMessages(data.messages || []);
      if (data.cohort && !cohort) setCohort(data.cohort);
      setError('');
    } catch(e:any) { setError(e?.message || 'Chat could not be loaded.'); }
  },[cohort,isTeacher]);
  useEffect(() => { load(); const timer=window.setInterval(load,6000); return () => window.clearInterval(timer); },[load]);
  const send = async (event:any) => {
    event.preventDefault();
    if(!draft.trim() || busy) return;
    setBusy(true); setError('');
    try {
      await api.post('/api/chat/messages',{message:draft.trim()});
      setDraft('');
      await load();
    } catch(e:any) { setError(e?.message || 'Message could not be sent.'); }
    finally { setBusy(false); }
  };
  return <section className="page">
    <div className="panel teacher-panel" style={{maxWidth:900,margin:'0 auto'}}>
      <div className="eyebrow dark"><MessageCircle size={15}/> COHORT COMMUNITY</div>
      <h2>ISOMO Cohort Chat</h2>
      <p>Discuss lessons, share ideas and ask questions with members of your assigned cohort. Messages refresh automatically.</p>
      {isTeacher && <label style={{display:'block',margin:'12px 0'}}>View cohort <select className="teacher-input" value={cohort} onChange={e=>setCohort(e.target.value)}><option value="">Choose a cohort</option>{cohorts.map(c=><option key={c}>{c}</option>)}</select></label>}
      {cohort && <div className="eyebrow dark">{cohort.toUpperCase()}</div>}
      <div style={{height:380,overflowY:'auto',border:'1px solid var(--line, #dce3e8)',borderRadius:12,padding:14,margin:'14px 0',background:'var(--surface, #fff)'}} aria-live="polite">
        {!messages.length && <p className="score-disclaimer">No messages yet. Start the conversation.</p>}
        {messages.map(m=><div key={m.id} style={{marginBottom:14,maxWidth:'88%'}}>
          <strong style={{fontSize:13}}>{m.sender_name || 'Scholar'}</strong>
          <div style={{padding:'9px 12px',borderRadius:12,background:'var(--panel, #f1f5f7)',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{m.message}</div>
          <small style={{color:'var(--muted, #687780)'}}>{new Date(m.created_at).toLocaleString()}</small>
        </div>)}
      </div>
      {!isTeacher && <form onSubmit={send} style={{display:'flex',gap:8}}>
        <input className="teacher-input" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={2000} placeholder="Write a message to your cohort…" aria-label="Message" />
        <button className="btn primary" disabled={!draft.trim() || busy}><Send size={16}/> Send</button>
        <button type="button" className="btn outline" onClick={load} aria-label="Refresh chat"><RefreshCw size={16}/></button>
      </form>}
      {isTeacher && <p className="score-disclaimer"><Eye size={14} style={{display:'inline',verticalAlign:'middle'}}/> Staff view · Read-only access. Learners are not shown when staff review cohort conversations.</p>}
      {error && <p role="alert" className="score-disclaimer">{error}</p>}
      {!isTeacher && <p className="score-disclaimer">Only scholars in your assigned cohort can access this conversation.</p>}
    </div>
  </section>;
}

```


---

## FILE: `src/DocumentManagement.tsx`

```tsx
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import './dms.css';
import { supabase } from './lib';
import { Archive, CalendarClock, FilePlus2, FileText, Link2, RefreshCw, Search, Trash2, ClipboardList, CheckCircle2 } from 'lucide-react';

type Doc = {
  id: string; document_code: string; title: string; document_type: string;
  department: string | null; owner_name: string | null; version: string;
  status: string; confidentiality: string; storage_url: string | null;
  review_date: string | null; last_reviewed: string | null; notes: string | null;
  updated_at: string;
};
type Task = {
  id: string; task_code: string; document_id: string | null; document_title: string | null;
  action_required: string; assigned_to: string | null; due_date: string | null;
  priority: string; progress: string; comments: string | null;
};

const inputClass = 'teacher-input';
const docStatuses = ['Draft','Received','In Review','Pending Approval','Approved','Published','Archived','Expired'];
const taskStatuses = ['Not Started','In Progress','Waiting','Completed','On Hold'];

export default function DocumentManagement() {
  const [tab, setTab] = useState<'documents'|'tasks'>('documents');
  const [docs, setDocs] = useState<Doc[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Doc|null>(null);
  const [showDocForm, setShowDocForm] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [docForm, setDocForm] = useState({title:'',document_type:'Policy',department:'',owner_name:'',version:'1.0',status:'Draft',confidentiality:'Internal',storage_url:'',review_date:'',notes:''});
  const [taskForm, setTaskForm] = useState({document_id:'',document_title:'',action_required:'Review document',assigned_to:'',due_date:'',priority:'Normal',progress:'Not Started',comments:''});

  const load = useCallback(async () => {
    const [d,t] = await Promise.all([
      supabase.from('isomo_documents').select('*').order('updated_at',{ascending:false}),
      supabase.from('isomo_document_tasks').select('*').order('created_at',{ascending:false})
    ]);
    if (d.error) throw d.error;
    if (t.error) throw t.error;
    setDocs((d.data||[]) as Doc[]);
    setTasks((t.data||[]) as Task[]);
  },[]);

  useEffect(() => {
    let alive = true;
    const initial = async () => {
      try { await load(); } catch (e:any) { if (alive) setMessage(e?.message || 'Could not load the document register.'); }
    };
    initial();
    const channel = supabase.channel('isomo-dms-live')
      .on('postgres_changes',{event:'*',schema:'public',table:'isomo_documents'},()=>{ if(alive) load().catch(()=>{}); })
      .on('postgres_changes',{event:'*',schema:'public',table:'isomo_document_tasks'},()=>{ if(alive) load().catch(()=>{}); })
      .subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  },[load]);

  const visibleDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter(d => !q || [d.document_code,d.title,d.document_type,d.department,d.owner_name,d.status].some(v=>String(v||'').toLowerCase().includes(q)));
  },[docs,search]);

  const openNewDoc = () => {
    setEditing(null);
    setDocForm({title:'',document_type:'Policy',department:'',owner_name:'',version:'1.0',status:'Draft',confidentiality:'Internal',storage_url:'',review_date:'',notes:''});
    setShowDocForm(true);
  };
  const saveDoc = async (e:FormEvent) => {
    e.preventDefault();
    if (!docForm.title.trim()) { setMessage('Enter a document title.'); return; }
    if (docForm.storage_url && !/^https:\/\//i.test(docForm.storage_url)) { setMessage('Storage link must begin with https://'); return; }
    setBusy(true); setMessage('');
    const payload = {...docForm,title:docForm.title.trim(),document_code:editing?.document_code || 'ISOMO-DOC-'+Date.now().toString(36).toUpperCase(),review_date:docForm.review_date || null};
    const result = editing
      ? await supabase.from('isomo_documents').update(payload).eq('id',editing.id)
      : await supabase.from('isomo_documents').insert(payload);
    setBusy(false);
    if (result.error) { setMessage(result.error.message); return; }
    setShowDocForm(false); setEditing(null); setMessage(editing ? 'Document updated.' : 'Document registered.');
    await load();
  };
  const editDoc = (d:Doc) => {
    setEditing(d);
    setDocForm({title:d.title,document_type:d.document_type,department:d.department||'',owner_name:d.owner_name||'',version:d.version,status:d.status,confidentiality:d.confidentiality,storage_url:d.storage_url||'',review_date:d.review_date||'',notes:d.notes||''});
    setShowDocForm(true);
  };
  const deleteDoc = async (d:Doc) => {
    if (!window.confirm('Delete '+d.title+' from the register?')) return;
    const {error} = await supabase.from('isomo_documents').delete().eq('id',d.id);
    setMessage(error?.message || 'Document record deleted.');
    if (!error) await load();
  };
  const saveTask = async (e:React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.action_required.trim()) { setMessage('Enter the action required.'); return; }
    setBusy(true);
    const selected = docs.find(d=>d.id===taskForm.document_id);
    const {error} = await supabase.from('isomo_document_tasks').insert({
      ...taskForm, task_code:'ISOMO-TASK-'+Date.now().toString(36).toUpperCase(),
      document_id:taskForm.document_id || null,
      document_title:selected?.title || taskForm.document_title || null,
      due_date:taskForm.due_date || null
    });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setShowTaskForm(false);
    setTaskForm({document_id:'',document_title:'',action_required:'Review document',assigned_to:'',due_date:'',priority:'Normal',progress:'Not Started',comments:''});
    setMessage('Task created.');
    await load();
  };
  const updateTask = async (task:Task, progress:string) => {
    const {error} = await supabase.from('isomo_document_tasks').update({progress}).eq('id',task.id);
    setMessage(error?.message || 'Task status updated.');
    if (!error) await load();
  };
  const deleteTask = async (task:Task) => {
    if (!window.confirm('Delete this task?')) return;
    const {error} = await supabase.from('isomo_document_tasks').delete().eq('id',task.id);
    setMessage(error?.message || 'Task deleted.');
    if (!error) await load();
  };
  const exportCsv = () => {
    const rows = [['Document ID','Title','Type','Department','Owner','Version','Status','Confidentiality','Storage Link','Review Date','Notes'],...docs.map(d=>[d.document_code,d.title,d.document_type,d.department||'',d.owner_name||'',d.version,d.status,d.confidentiality,d.storage_url||'',d.review_date||'',d.notes||''])];
    const csv = rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a'); a.href=url; a.download='isomo-document-register.csv'; a.click(); URL.revokeObjectURL(url);
  };

  const overdue = tasks.filter(t=>t.due_date && t.due_date < new Date().toISOString().slice(0,10) && t.progress!=='Completed').length;
  return <section className="panel teacher-panel isomo-dms">
    <div className="panel-head"><div><div className="eyebrow dark">TEACHER-ONLY · LIVE WORKSPACE</div><h2><Archive size={21}/> Document Management System</h2><p>Register, locate, review and track ISOMO documents. Changes sync live for authorised teachers.</p></div><button className="btn outline" onClick={()=>load().then(()=>setMessage('Register refreshed.')).catch((e:any)=>setMessage(e.message))}><RefreshCw size={14}/> Refresh</button></div>
    <div className="stats-grid dms-stats">
      <div className="stat-card"><div className="stat-icon teal"><FileText/></div><div className="stat-label">Documents</div><div className="stat-value">{docs.length}</div></div>
      <div className="stat-card"><div className="stat-icon gold"><CalendarClock/></div><div className="stat-label">Awaiting review</div><div className="stat-value">{docs.filter(d=>['In Review','Pending Approval'].includes(d.status)).length}</div></div>
      <div className="stat-card"><div className="stat-icon purple"><ClipboardList/></div><div className="stat-label">Open tasks</div><div className="stat-value">{tasks.filter(t=>t.progress!=='Completed').length}</div></div>
      <div className="stat-card"><div className="stat-icon gold"><CalendarClock/></div><div className="stat-label">Overdue tasks</div><div className="stat-value">{overdue}</div></div>
    </div>
    <div className="dms-toolbar">
      <div className="dms-tabs"><button className={'btn '+(tab==='documents'?'primary':'outline')} onClick={()=>setTab('documents')}><FileText size={15}/> Document register</button><button className={'btn '+(tab==='tasks'?'primary':'outline')} onClick={()=>setTab('tasks')}><ClipboardList size={15}/> Task tracker</button></div>
      {tab==='documents' ? <div className="dms-actions"><label className="dms-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search documents"/></label><button className="btn outline" onClick={exportCsv}>Export CSV</button><button className="btn primary" onClick={openNewDoc}><FilePlus2 size={15}/> Add document</button></div> : <button className="btn primary" onClick={()=>setShowTaskForm(true)}><FilePlus2 size={15}/> Add task</button>}
    </div>
    {message && <div className="note-box" role="status">{message}</div>}
    {showDocForm && <form className="panel dms-form" onSubmit={saveDoc}>
      <h3>{editing?'Edit document':'Register a document'}</h3>
      <div className="teacher-grid">
        <input className={inputClass} required placeholder="Document title" value={docForm.title} onChange={e=>setDocForm(p=>({...p,title:e.target.value}))}/>
        <select className={inputClass} value={docForm.document_type} onChange={e=>setDocForm(p=>({...p,document_type:e.target.value}))}>{['Policy','Form','Report','Agreement','Certificate','Invoice','Letter','Minutes','Procedure','Other'].map(v=><option key={v}>{v}</option>)}</select>
        <input className={inputClass} placeholder="Department / owner" value={docForm.department} onChange={e=>setDocForm(p=>({...p,department:e.target.value}))}/>
        <input className={inputClass} placeholder="Responsible person" value={docForm.owner_name} onChange={e=>setDocForm(p=>({...p,owner_name:e.target.value}))}/>
        <input className={inputClass} placeholder="Version (e.g. 1.0)" value={docForm.version} onChange={e=>setDocForm(p=>({...p,version:e.target.value}))}/>
        <select className={inputClass} value={docForm.status} onChange={e=>setDocForm(p=>({...p,status:e.target.value}))}>{docStatuses.map(v=><option key={v}>{v}</option>)}</select>
        <select className={inputClass} value={docForm.confidentiality} onChange={e=>setDocForm(p=>({...p,confidentiality:e.target.value}))}>{['Public','Internal','Confidential','Restricted'].map(v=><option key={v}>{v}</option>)}</select>
        <input className={inputClass} type="date" value={docForm.review_date} onChange={e=>setDocForm(p=>({...p,review_date:e.target.value}))}/>
        <input className={inputClass} type="url" placeholder="Google Drive / secure file URL (https://)" value={docForm.storage_url} onChange={e=>setDocForm(p=>({...p,storage_url:e.target.value}))}/>
        <textarea className={inputClass} rows={2} placeholder="Notes" value={docForm.notes} onChange={e=>setDocForm(p=>({...p,notes:e.target.value}))}/>
      </div>
      <div className="access-actions"><button className="btn primary" disabled={busy}>{busy?'Saving…':'Save document'}</button><button type="button" className="btn outline" onClick={()=>setShowDocForm(false)}>Cancel</button></div>
    </form>}
    {showTaskForm && <form className="panel dms-form" onSubmit={saveTask}>
      <h3>Create a document task</h3>
      <div className="teacher-grid">
        <select className={inputClass} value={taskForm.document_id} onChange={e=>setTaskForm(p=>({...p,document_id:e.target.value}))}><option value="">No linked document</option>{docs.map(d=><option key={d.id} value={d.id}>{d.document_code} · {d.title}</option>)}</select>
        <input className={inputClass} required placeholder="Action required" value={taskForm.action_required} onChange={e=>setTaskForm(p=>({...p,action_required:e.target.value}))}/>
        <input className={inputClass} placeholder="Assign to" value={taskForm.assigned_to} onChange={e=>setTaskForm(p=>({...p,assigned_to:e.target.value}))}/>
        <input className={inputClass} type="date" value={taskForm.due_date} onChange={e=>setTaskForm(p=>({...p,due_date:e.target.value}))}/>
        <select className={inputClass} value={taskForm.priority} onChange={e=>setTaskForm(p=>({...p,priority:e.target.value}))}>{['Low','Normal','High','Urgent'].map(v=><option key={v}>{v}</option>)}</select>
        <textarea className={inputClass} rows={2} placeholder="Comments / next step" value={taskForm.comments} onChange={e=>setTaskForm(p=>({...p,comments:e.target.value}))}/>
      </div>
      <div className="access-actions"><button className="btn primary" disabled={busy}>{busy?'Saving…':'Create task'}</button><button type="button" className="btn outline" onClick={()=>setShowTaskForm(false)}>Cancel</button></div>
    </form>}
    {tab==='documents' ? <div className="dms-table-wrap"><table className="dms-table"><thead><tr><th>Document</th><th>Type / Owner</th><th>Status</th><th>Confidentiality</th><th>Review date</th><th>File</th><th>Actions</th></tr></thead><tbody>
      {visibleDocs.map(d=><tr key={d.id}><td><strong>{d.title}</strong><small>{d.document_code} · v{d.version}</small></td><td>{d.document_type}<small>{d.department||d.owner_name||'—'}</small></td><td><span className={'dms-status '+d.status.toLowerCase().replace(/\s/g,'-')}>{d.status}</span></td><td>{d.confidentiality}</td><td>{d.review_date||'—'}</td><td>{d.storage_url?<a href={d.storage_url} target="_blank" rel="noreferrer"><Link2 size={14}/> Open</a>:'—'}</td><td><div className="dms-row-actions"><button className="btn outline" onClick={()=>editDoc(d)}>Edit</button><button className="btn outline" aria-label={'Delete '+d.title} onClick={()=>deleteDoc(d)}><Trash2 size={14}/></button></div></td></tr>)}
      {!visibleDocs.length && <tr><td colSpan={7} className="dms-empty">No documents found. Add your first document record.</td></tr>}
    </tbody></table></div> : <div className="dms-table-wrap"><table className="dms-table"><thead><tr><th>Task</th><th>Document</th><th>Assigned to</th><th>Due</th><th>Priority</th><th>Progress</th><th>Action</th></tr></thead><tbody>
      {tasks.map(t=><tr key={t.id}><td><strong>{t.action_required}</strong><small>{t.task_code}</small></td><td>{t.document_title||'—'}</td><td>{t.assigned_to||'—'}</td><td>{t.due_date||'—'}</td><td>{t.priority}</td><td><select className={inputClass} value={t.progress} onChange={e=>updateTask(t,e.target.value)}>{taskStatuses.map(v=><option key={v}>{v}</option>)}</select></td><td><button className="btn outline" onClick={()=>deleteTask(t)} aria-label="Delete task"><Trash2 size={14}/></button></td></tr>)}
      {!tasks.length && <tr><td colSpan={7} className="dms-empty">No tasks yet. Add a task to track document work.</td></tr>}
    </tbody></table></div>}
    <p className="score-disclaimer"><CheckCircle2 size={14}/> Access is enforced by Supabase Row Level Security: only approved teacher and administrator accounts can read or change these records. Documents remain in their secured Drive or file location; this register stores metadata and links.</p>
  </section>;
}

```


---

## FILE: `src/FloatingFocusMusic.css`

```css
/* Generated using AppDeploy UI skill */
.focus-music-float-wrap{position:fixed;z-index:1200;display:flex;align-items:flex-end;gap:10px}
.focus-music-float-button{position:relative;width:54px;height:54px;border:1px solid #d7e1e4;border-radius:50%;display:grid;place-items:center;background:#153746;color:#eac36e;box-shadow:0 9px 30px #0c243644;touch-action:none;user-select:none;cursor:grab}
.focus-music-float-button.dragging{cursor:grabbing;transform:scale(1.06)}
.focus-music-grip{position:absolute;top:5px;right:5px;color:#8ca9b3}
.focus-music-live-dot{position:absolute;top:4px;left:4px;width:9px;height:9px;background:#67c69b;border:2px solid #153746;border-radius:50%}
.focus-music-float-panel{position:absolute;right:64px;bottom:0;width:min(370px,calc(100vw - 92px));max-height:min(78vh,680px);overflow:auto;padding:15px;border:1px solid #dce5e8;border-radius:18px;background:#fff;color:#203849;box-shadow:0 18px 48px #0c243633;transition:opacity .16s,transform .16s}
.focus-music-float-panel.closed{visibility:hidden;opacity:0;pointer-events:none;transform:translateY(5px)}
.focus-music-float-panel header{display:flex;justify-content:space-between;align-items:center;position:sticky;top:-15px;margin:-15px -15px 0;padding:14px 15px;background:#fff;border-bottom:1px solid #edf0f1;z-index:2}
.focus-music-float-panel header>div{display:flex;align-items:center;gap:8px;color:#41649b}
.focus-music-float-panel header strong{font-size:14px}
.focus-music-float-panel header button{border:0;background:transparent;color:#72828d;padding:5px}
.focus-music-float-panel>p{font-size:11px;line-height:1.6;color:#7a8994;margin:10px 0 12px}
.focus-music-search{display:flex;align-items:center;gap:8px;padding:10px 11px;border:1px solid #e2e8ed;border-radius:10px;color:#80909a;background:#f9fbfc}
.focus-music-search input{width:100%;border:0;outline:0;background:transparent;color:#344e63;font:inherit;font-size:11px}
.focus-music-genres{display:grid;gap:9px;margin-top:12px}
.focus-music-genre{border:1px solid #e5eaed;border-radius:12px;overflow:hidden}
.focus-music-genre-heading{width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:11px;background:#f7f9fa;color:#405b70;text-align:left;border:0}
.focus-music-genre-heading span{display:grid;gap:3px}
.focus-music-genre-heading strong{font-size:11px}
.focus-music-genre-heading small{font-size:9px;color:#87949c}
.focus-music-genre-heading svg{transition:transform .15s}
.focus-music-genre-heading svg.rotated{transform:rotate(-90deg)}
.focus-music-track-list{display:grid;gap:6px;padding:8px}
.focus-music-track-list button{display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;padding:10px;border:1px solid #e2e8ed;border-radius:9px;background:#fff;color:#4c659a}
.focus-music-track-list button.chosen{border-color:#7e96c5;background:#edf2fb}
.focus-music-track-list button span{display:grid;gap:3px}
.focus-music-track-list strong{font-size:11px;color:#344e63}
.focus-music-track-list small{font-size:9px;color:#82909a}
.focus-music-now-playing{display:flex;align-items:center;gap:6px;margin-top:10px;padding:9px;border-radius:9px;background:#edf6f1;color:#3e765f;font-size:10px}
.focus-music-now-playing span{flex:1}
.focus-music-now-playing button{border:0;border-radius:7px;background:#fff;color:#527b6b;padding:6px 8px;font-size:10px;font-weight:700}
.focus-music-not-playing{display:block;margin:12px 0;color:#82909a;font-size:10px}
.focus-music-tip{margin-top:10px;color:#87939b;font-size:9px;line-height:1.5}
.focus-music-empty{padding:12px;color:#87939b;font-size:11px}
.focus-music-player-embed{display:block;width:100%;height:116px;margin:10px 0 0;border:0;border-radius:10px;background:#102b3a}
@media(max-width:600px){.focus-music-float-panel{width:min(330px,calc(100vw - 82px));padding:12px}.focus-music-float-panel header{top:-12px;margin:-12px -12px 0;padding:12px}.focus-music-float-button{width:48px;height:48px}}

```


---

## FILE: `src/FloatingFocusMusic.tsx`

```tsx
import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Music2, Play, Pause, X, Grip, Volume2, Search, ChevronDown } from 'lucide-react';
import './FloatingFocusMusic.css';

const genres = [
  { id: 'lofi', name: 'Lo-fi & chill beats', description: 'Soft rhythms for steady study', tracks: [
    { id: 'lofi-study', title: 'Soft Lo-fi Study Beats', style: 'Gentle mellow beats', video: 'pe0UjxjNfLY' },
    { id: 'chill-instrumental', title: 'Chill Instrumental Mix', style: 'Relaxed background instrumentals', video: 'PSvcVB8uV0g' },
  ]},
  { id: 'world', name: 'Acoustic & world instrumentals', description: 'Airy, organic sounds', tracks: [
    { id: 'handpan', title: 'Handpan & Flute', style: 'Slow, airy instrumentals', video: 'p4mYhEGC7Z4' },
  ]},
  { id: 'classical', name: 'Piano & strings', description: 'Quiet melodies for deep concentration', tracks: [
    { id: 'piano', title: 'Felt Piano & Cello', style: 'Quiet piano and strings', video: '65J3eJH_yMY' },
  ]},
  { id: 'ambient', name: 'Nature & ambient', description: 'Gentle soundscapes without a strong beat', tracks: [
    { id: 'rain', title: 'Rainy Deep Focus', style: 'Soft ambient rain', video: 'xJmw-kzd9uo' },
  ]},
];
type Track = (typeof genres)[number]['tracks'][number];

export default function FloatingFocusMusic() {
  const [open, setOpen] = useState(false);
  const [track, setTrack] = useState<Track | null>(null);
  const [position, setPosition] = useState({ x: 0, y: 160 });
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const dragRef = useRef<{px:number;py:number;x:number;y:number}|null>(null);
  const draggedRef = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('isomo-focus-music-position');
      if (saved) setPosition(JSON.parse(saved));
    } catch {}
    const openPanel = () => setOpen(true);
    document.addEventListener('isomo-open-focus-music', openPanel);
    return () => document.removeEventListener('isomo-open-focus-music', openPanel);
  }, []);

  const startDrag = (e: PointerEvent<HTMLButtonElement>) => {
    dragRef.current = { px: e.clientX, py: e.clientY, x: position.x, y: position.y };
    draggedRef.current = false;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveDrag = (e: PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    const d = dragRef.current;
    if (Math.abs(e.clientX-d.px)+Math.abs(e.clientY-d.py)>5) draggedRef.current = true;
    const x = Math.max(0, Math.min(window.innerWidth - 64, d.x + e.clientX - d.px));
    const y = Math.max(8, Math.min(window.innerHeight - 64, d.y + e.clientY - d.py));
    setPosition({ x, y });
  };
  const endDrag = () => {
    dragRef.current = null;
    setDragging(false);
    try { localStorage.setItem('isomo-focus-music-position', JSON.stringify(position)); } catch {}
  };
  const toggleGenre = (id: string) => setCollapsed(items => items.includes(id) ? items.filter(x => x !== id) : [...items, id]);
  const query = search.trim().toLowerCase();

  return (
    <div className="focus-music-float-wrap" style={{ left: position.x || undefined, right: position.x ? undefined : 14, top: position.y }}>
      <button className={'focus-music-float-button' + (dragging ? ' dragging' : '')} aria-label="Drag or open Focus Music" title="Drag to move · Click to open music library" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onClick={() => { if (!draggedRef.current) setOpen(v => !v); draggedRef.current = false; }}>
        <Grip size={14} className="focus-music-grip"/><Music2 size={18}/>{track ? <span className="focus-music-live-dot"/> : null}
      </button>
      <section className={'focus-music-float-panel' + (open ? '' : ' closed')} aria-label="Focus Music library" aria-hidden={!open}>
        <header><div><Music2 size={17}/><strong>Focus Music Library</strong></div><button onClick={() => setOpen(false)} aria-label="Close music panel"><X size={17}/></button></header>
        <p>Browse the full list by genre. Choose a track to start; your music stays available as you move around ISOMO.</p>
        <label className="focus-music-search"><Search size={15}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search songs or genres..." aria-label="Search music"/></label>
        <div className="focus-music-genres">
          {genres.map(genre => {
            const visible = genre.tracks.filter(t => (t.title + ' ' + t.style + ' ' + genre.name).toLowerCase().includes(query));
            if (!visible.length) return null;
            const isCollapsed = collapsed.includes(genre.id) && !query;
            return <section className="focus-music-genre" key={genre.id}>
              <button className="focus-music-genre-heading" onClick={() => toggleGenre(genre.id)} aria-expanded={!isCollapsed}>
                <span><strong>{genre.name}</strong><small>{genre.description} · {visible.length} {visible.length === 1 ? 'track' : 'tracks'}</small></span><ChevronDown size={16} className={isCollapsed ? 'rotated' : ''}/>
              </button>
              {!isCollapsed && <div className="focus-music-track-list">{visible.map(t => <button key={t.id} className={track?.id === t.id ? 'chosen' : ''} onClick={() => setTrack(t)}><span><strong>{t.title}</strong><small>{t.style}</small></span>{track?.id === t.id ? <Pause size={16}/> : <Play size={16}/>}</button>)}</div>}
            </section>;
          })}
          {query && !genres.some(g => g.tracks.some(t => (t.title + ' ' + t.style + ' ' + g.name).toLowerCase().includes(query))) && <p className="focus-music-empty">No tracks match that search. Try another title or genre.</p>}
        </div>
        {track && <iframe className="focus-music-player-embed" key={track.id} src={'https://www.youtube-nocookie.com/embed/' + track.video + '?autoplay=1&controls=1&rel=0&playsinline=1'} title={track.title} allow="autoplay; encrypted-media; picture-in-picture" />}
        {track ? <div className="focus-music-now-playing"><Volume2 size={15}/><span>Selected: {track.title}</span><button onClick={() => setTrack(null)}>Stop</button></div> : <small className="focus-music-not-playing">Music is off until you choose a track.</small>}
        <div className="focus-music-tip">Use the player controls to pause or adjust volume. Music does not start automatically.</div>
      </section>
    </div>
  );
}

```


---

## FILE: `src/FluencyStudio.css`

```css
.fluency-studio{margin:26px 0;padding:22px;border:1px solid var(--line,#e0e8e4);border-radius:18px;background:var(--surface,#fff)}.fluency-head{display:flex;justify-content:space-between;gap:18px;align-items:center}.fluency-kicker{font-size:9px;letter-spacing:.16em;font-weight:900;color:#669079}.fluency-head h2{font-size:22px;margin:6px 0}.fluency-head p{max-width:700px;color:var(--muted,#788984);font-size:11px;line-height:1.7;margin:0}.fluency-mark{display:grid;justify-items:center;gap:5px;min-width:110px;padding:13px;border-radius:13px;background:#edf5ef;color:#2c684e}.fluency-mark small{font-size:9px;color:#668476}.fluency-tabs{display:flex;gap:7px;margin:18px 0 13px}.fluency-tabs button{display:flex;align-items:center;gap:6px;padding:9px 12px;border:1px solid var(--line,#e2e9e5);border-radius:9px;background:transparent;color:var(--muted,#71837e);font-size:10px;font-weight:800;cursor:pointer}.fluency-tabs button.active{background:#e8f2eb;border-color:#bfd8c7;color:#286348}.fluency-tools{display:grid;gap:10px;margin-bottom:13px}.fluency-search{display:flex;align-items:center;gap:8px;max-width:400px;padding:9px 11px;border:1px solid var(--line,#e1e9e5);border-radius:9px}.fluency-search input{width:100%;border:0;outline:0;background:transparent;color:inherit;font:inherit;font-size:11px}.fluency-categories{display:flex;gap:6px;overflow:auto;padding-bottom:5px}.fluency-categories button{white-space:nowrap;padding:6px 9px;border:1px solid var(--line,#e1e9e5);border-radius:20px;background:transparent;color:var(--muted,#71837e);font-size:9px;cursor:pointer}.fluency-categories button.active{background:#e8f2eb;color:#286348;border-color:#bfd8c7}.fluency-word-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.fluency-word-card{padding:13px;border:1px solid var(--line,#e5ebe7);border-radius:11px}.fluency-word-top{display:flex;justify-content:space-between;align-items:center}.fluency-word-top span,.fluency-sentence-card>span{font-size:8px;text-transform:uppercase;letter-spacing:.1em;font-weight:900;color:#71907e}.fluency-word-top button{border:0;background:transparent;color:#5f8d73;cursor:pointer}.fluency-word-card h3{font-size:16px;margin:5px 0}.fluency-word-card>p{font-size:10px;line-height:1.5;color:var(--muted,#71837e);min-height:30px;margin:0 0 8px}.fluency-word-card blockquote{margin:0;padding:8px;border-left:2px solid #8bb59a;background:#f5f8f5;color:#455f50;font-size:10px;line-height:1.55}.fluency-word-bottom{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:9px}.fluency-word-bottom small{font-size:8px;color:var(--muted,#7b8c85)}.fluency-word-bottom button{display:flex;align-items:center;gap:3px;border:0;background:transparent;color:#2e7253;font-size:9px;font-weight:800;cursor:pointer}.fluency-sentence-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.fluency-sentence-card{padding:13px;border:1px solid var(--line,#e5ebe7);border-radius:11px}.fluency-sentence-card p{font-size:11px;line-height:1.7;margin:8px 0 11px}.fluency-sentence-card>div{display:flex;gap:7px}.fluency-sentence-card button{display:flex;align-items:center;gap:5px;padding:6px 8px;border:1px solid var(--line,#e1e9e5);border-radius:7px;background:transparent;color:#3d7357;font-size:9px;cursor:pointer}.fluency-practice-note{display:flex;gap:10px;margin-top:16px;padding:13px;border-radius:11px;background:#eff6f0;color:#416b54;font-size:10px;line-height:1.7}.fluency-practice-note svg{flex-shrink:0}.fluency-practice-note p{margin:4px 0 0}@media(max-width:900px){.fluency-word-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.fluency-studio{padding:15px}.fluency-head{align-items:start}.fluency-mark{min-width:80px;padding:9px}.fluency-mark b{font-size:11px}.fluency-head h2{font-size:19px}.fluency-word-grid,.fluency-sentence-grid{grid-template-columns:1fr}}
```


---

## FILE: `src/FluencyStudio.tsx`

```tsx
import {useMemo,useState} from 'react';
import {BookOpen,Volume2,Search,MessageCircle,ChevronDown,ChevronUp,Sparkles} from 'lucide-react';
import './FluencyStudio.css';
const words=[
['Academic','analyse','examine something carefully to understand it','The researcher analysed the survey responses before drawing a conclusion.','analyse data'],
['Academic','assess','judge the quality, importance or value of something','Teachers assess progress through assignments, discussion and practical work.','assess performance'],
['Academic','coherent','clear, logical and well organised','A coherent argument connects each claim to relevant evidence.','coherent argument'],
['Academic','comprehensive','including all or nearly all important details','The report provides a comprehensive overview of the problem.','comprehensive review'],
['Academic','demonstrate','show clearly through evidence or an example','The experiment demonstrates how temperature affects the reaction rate.','demonstrate ability'],
['Academic','evaluate','consider evidence to make a reasoned judgement','Students should evaluate sources before citing them in an essay.','evaluate evidence'],
['Academic','hypothesis','a proposed explanation that can be tested','The team developed a hypothesis and designed an experiment to test it.','test a hypothesis'],
['Academic','interpret','explain the meaning of information','Readers must interpret the graph rather than simply repeat its figures.','interpret results'],
['Academic','significant','important, meaningful or large enough to matter','The intervention produced a significant improvement in attendance.','significant impact'],
['Academic','synthesise','combine ideas or evidence into a new understanding','A strong literature review synthesises findings from several studies.','synthesise research'],
['Academic','valid','well founded, logical or supported by evidence','The conclusion is valid only if the measurements are reliable.','valid conclusion'],
['Academic','reliable','consistently accurate or dependable','Reliable data allows researchers to compare results with confidence.','reliable evidence'],
['Science','variable','a factor that can change in an experiment or situation','The researchers changed one variable while keeping the others constant.','independent variable'],
['Science','observation','information gathered by carefully watching or measuring','One observation was that the solution changed colour.','make an observation'],
['Science','mechanism','the process through which something happens','The study explains the mechanism by which plants absorb nutrients.','underlying mechanism'],
['Science','evidence','information that supports or challenges a claim','The available evidence does not support that explanation.','supporting evidence'],
['Science','molecule','a group of atoms bonded together','A water molecule contains two hydrogen atoms and one oxygen atom.','water molecule'],
['Science','ecosystem','living organisms and their physical environment interacting','Pollution can disrupt the balance of an entire ecosystem.','fragile ecosystem'],
['Science','gravity','the force that attracts objects towards one another','Gravity keeps planets in orbit around the Sun.','force of gravity'],
['Science','circuit','a complete path through which electric current can flow','The bulb lights up when the circuit is closed.','electrical circuit'],
['People & Society','perspective','a particular way of thinking about or viewing something','Listening to another perspective can change how we understand a conflict.','different perspective'],
['People & Society','empathy','the ability to understand another person’s feelings','Empathy helps community workers respond respectfully to people’s needs.','show empathy'],
['People & Society','behaviour','the way a person or group acts','Researchers observed how the environment influenced consumer behaviour.','human behaviour'],
['People & Society','incentive','something that encourages a person to act','A small financial incentive may encourage households to recycle.','financial incentive'],
['People & Society','inequality','an unfair difference in opportunity, status or resources','The programme aims to reduce inequality in access to education.','reduce inequality'],
['People & Society','wellbeing','the state of being comfortable, healthy and content','Regular exercise can support physical and emotional wellbeing.','mental wellbeing'],
['People & Society','community','people living in or connected to a particular area or interest','The community worked together to improve access to clean water.','local community'],
['People & Society','sustainable','able to continue without exhausting resources or causing lasting harm','The school introduced a sustainable approach to managing waste.','sustainable development'],
['Argument & Discussion','assert','state an idea or belief confidently','The author asserts that public transport should receive greater investment.','assert a claim'],
['Argument & Discussion','challenge','question whether an idea or assumption is correct','New findings challenge the assumption that the method works in every setting.','challenge an assumption'],
['Argument & Discussion','consequently','as a result of something','The roads were flooded; consequently, several schools closed temporarily.','consequently, the result'],
['Argument & Discussion','contradict','say the opposite of, or conflict with, a statement','The second witness appeared to contradict the earlier account.','contradict a claim'],
['Argument & Discussion','justify','give a good reason for a decision or action','The project leader must justify the use of the available budget.','justify a decision'],
['Argument & Discussion','nevertheless','despite what has just been said','The task was difficult; nevertheless, the group completed it on time.','nevertheless, continue'],
['Argument & Discussion','whereas','while showing a contrast between two things','Some learners prefer reading, whereas others learn more effectively through discussion.','whereas, in contrast'],
['Argument & Discussion','plausible','seeming reasonable or likely to be true','The explanation is plausible, but further testing is required.','plausible explanation'],
['Argument & Discussion','nuance','a small but important difference in meaning or feeling','The discussion revealed important nuances in the participants’ experiences.','subtle nuance'],
['Work & Projects','allocate','distribute resources or responsibilities for a purpose','The team allocated tasks according to each member’s strengths.','allocate resources'],
['Work & Projects','collaborate','work together towards a shared goal','Students collaborated to design a low-cost water filter.','collaborate effectively'],
['Work & Projects','feasible','possible and practical in the circumstances','The group selected a feasible design that could be built with local materials.','feasible solution'],
['Work & Projects','implement','put a plan or decision into action','The school will implement the new reading programme next term.','implement a strategy'],
['Work & Projects','milestone','an important stage or event in a longer project','Completing the prototype was a major milestone for the team.','reach a milestone'],
['Work & Projects','prioritise','decide which tasks are most important','We must prioritise safety before beginning the construction work.','prioritise tasks'],
['Work & Projects','prototype','an early model used to test an idea','The students built a prototype before producing the final device.','build a prototype'],
['Work & Projects','refine','improve something by making small changes','The team refined its presentation after receiving feedback.','refine an argument'],
['Work & Projects','resourceful','good at finding practical ways to solve problems','A resourceful team can adapt when materials are limited.','resourceful approach'],
['Work & Projects','outcome','the result of an action or process','The final outcome depended on planning, teamwork and careful testing.','measurable outcome'],
['Precision & Description','abundant','existing in large quantities','The region has abundant sunlight for solar energy projects.','abundant resources'],
['Precision & Description','ambiguous','unclear because it can have more than one meaning','The instructions were ambiguous, so the students asked for clarification.','ambiguous wording'],
['Precision & Description','meticulous','very careful and attentive to detail','The laboratory assistant kept meticulous records of every measurement.','meticulous attention'],
['Precision & Description','resilient','able to recover after difficulty','A resilient community can organise support after a natural disaster.','resilient community'],
['Precision & Description','versatile','able to be used for many different purposes','A versatile tool can support several stages of the project.','versatile skill'],
['Precision & Description','predominantly','mainly or mostly','The survey participants were predominantly young adults.','predominantly rural'],
['Precision & Description','inevitable','certain to happen and impossible to avoid','Some uncertainty is inevitable when a project involves new technology.','inevitable change']
] as const;
const sentences=[
['Giving an opinion','From my perspective, the most effective way to address this issue is to combine practical action with long-term planning.'],
['Giving an opinion','I would argue that the benefits outweigh the disadvantages, provided that the programme is implemented carefully.'],
['Explaining a reason','One important reason for this is that access to reliable information enables people to make informed decisions.'],
['Explaining a reason','This matters because a solution that appears affordable at first may create additional costs over time.'],
['Adding an example','For instance, a school could establish a small demonstration garden where learners test different irrigation methods.'],
['Adding an example','A useful example can be seen in community recycling initiatives, where residents cooperate to reduce household waste.'],
['Comparing ideas','Whereas individual work encourages independence, group projects allow learners to exchange knowledge and challenge assumptions.'],
['Comparing ideas','Both approaches have value; however, the most appropriate choice depends on the project’s purpose and available resources.'],
['Cause and effect','Because the team collected consistent measurements, it was able to identify a pattern that had previously gone unnoticed.'],
['Cause and effect','Limited access to clean water can affect public health, school attendance and local economic activity.'],
['Qualifying a claim','Although this approach may be effective in urban areas, it should be adapted to the needs of rural communities.'],
['Qualifying a claim','The findings are promising; nevertheless, a larger sample would be needed before making a general conclusion.'],
['Developing an argument','This evidence supports the proposal because it demonstrates a clear connection between the intervention and the observed improvement.'],
['Developing an argument','A further consideration is whether the solution can be maintained after the initial funding has ended.'],
['Describing a process','First, the group identifies the problem; next, it gathers evidence, tests possible solutions and evaluates the results.'],
['Describing a process','Once the prototype has been assembled, the students can test its performance under realistic conditions.'],
['Reflecting on learning','The most valuable lesson I learned was that careful preparation makes it easier to respond when unexpected difficulties arise.'],
['Reflecting on learning','If I were to repeat the project, I would collect baseline data earlier and involve community members in the planning stage.'],
['Concluding clearly','Overall, the proposal offers a practical response, but its success will depend on consistent monitoring and community participation.'],
['Concluding clearly','For these reasons, I believe the initiative is worth pursuing, especially if its results are reviewed transparently.'],
['Complex sentence practice','Even though the original design was inexpensive, the team modified it because the first test revealed a safety concern.'],
['Complex sentence practice','Students who explain a concept in their own words often discover which parts they understand and which require further study.'],
['Complex sentence practice','The project succeeded not simply because the members worked hard, but because they communicated regularly and shared responsibility.'],
['Academic description','The chart illustrates a gradual increase in participation, followed by a period of relative stability.'],
['Academic description','The results suggest a possible relationship between regular practice and improved confidence, although they do not establish causation.'],
['Academic description','The photograph depicts several volunteers working together to restore a section of land near a residential area.'],
['Problem solving','Rather than treating the symptoms alone, the team investigated the underlying causes before proposing an intervention.'],
['Problem solving','A realistic solution should be affordable, accessible to the intended users and suitable for the local environment.'],
['Fluent transitions','Having considered the main advantages, it is also necessary to acknowledge the limitations of this approach.'],
['Fluent transitions','In addition to improving efficiency, the redesigned process could make the service more accessible to people with limited mobility.']
] as const;
function speak(t:string){if(!('speechSynthesis'in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='en-US';window.speechSynthesis.speak(u);}
export default function FluencyStudio(){const [mode,setMode]=useState<'words'|'sentences'>('words');const [category,setCategory]=useState('All');const [query,setQuery]=useState('');const [opened,setOpened]=useState<string[]>([]);
 const categories=['All',...Array.from(new Set(words.map(w=>w[0])))];
 const filtered=useMemo(()=>words.filter(w=>(category==='All'||w[0]===category)&&w.slice(1).join(' ').toLowerCase().includes(query.toLowerCase())),[category,query]);
 const toggle=(w:string)=>setOpened(v=>v.includes(w)?v.filter(x=>x!==w):[...v,w]);
 return <section className="fluency-studio"><div className="fluency-head"><div><span className="fluency-kicker">ISOMO FLUENCY STUDIO</span><h2>Move from knowing words to expressing ideas.</h2><p>Study vocabulary in context, learn natural word partnerships and practise complete sentences that help you explain, compare, argue and reflect.</p></div><div className="fluency-mark"><Sparkles size={25}/><b>{words.length} words</b><small>{sentences.length} model sentences</small></div></div>
 <div className="fluency-tabs"><button className={mode==='words'?'active':''} onClick={()=>setMode('words')}><BookOpen size={15}/> Vocabulary bank</button><button className={mode==='sentences'?'active':''} onClick={()=>setMode('sentences')}><MessageCircle size={15}/> Sentence builder</button></div>
 {mode==='words'?<><div className="fluency-tools"><div className="fluency-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search words, meanings or examples…"/></div><div className="fluency-categories">{categories.map(c=><button key={c} className={category===c?'active':''} onClick={()=>setCategory(c)}>{c}</button>)}</div></div><div className="fluency-word-grid">{filtered.map(w=><article className="fluency-word-card" key={w[1]}><div className="fluency-word-top"><span>{w[0]}</span><button onClick={()=>speak(w[1])} aria-label={'Hear '+w[1]}><Volume2 size={16}/></button></div><h3>{w[1]}</h3><p>{opened.includes(w[1])?w[2]:'Tap “meaning” to reveal the definition.'}</p><blockquote>{w[3]}</blockquote><div className="fluency-word-bottom"><small>Common phrase: <b>{w[4]}</b></small><button onClick={()=>toggle(w[1])}>{opened.includes(w[1])?'Hide meaning':'Meaning'} {opened.includes(w[1])?<ChevronUp size={13}/>:<ChevronDown size={13}/>}</button></div></article>)}</div></>:<div className="fluency-sentence-grid">{sentences.map((s,i)=><article key={i} className="fluency-sentence-card"><span>{s[0]}</span><p>{s[1]}</p><div><button onClick={()=>speak(s[1])}><Volume2 size={14}/> Listen</button><button onClick={()=>navigator.clipboard?.writeText(s[1])}>Copy model</button></div></article>)}</div>}
 <div className="fluency-practice-note"><Sparkles size={17}/><div><b>Make every sentence your own.</b><p>Read the model aloud, replace its topic with one from your life, then expand it with a reason, an example and a consequence. Record yourself if possible. Aim to communicate a complete thought rather than inserting advanced words without a clear purpose.</p></div></div>
 </section>;
}

```


---

## FILE: `src/LanguageLearning.css`

```css
/* Generated using AppDeploy UI skill */
.language-learning-page{max-width:1100px;margin:0 auto;color:var(--ink,#294552)}
.language-game-top{display:flex;align-items:center;justify-content:space-between;gap:22px;padding:28px 30px;border-radius:20px;background:radial-gradient(circle at 8% 110%,#3e806c 0,transparent 42%),linear-gradient(120deg,#183d39,#245d50);color:white;box-shadow:0 14px 34px #183e3026}
.language-eyebrow{display:block;color:#6b927f;font-size:9px;font-weight:900;letter-spacing:.17em;text-transform:uppercase}
.language-game-top .language-eyebrow{color:#c5e5d2}
.language-game-top h1{margin:9px 0 7px;font-size:clamp(25px,3.6vw,38px);letter-spacing:-.035em}
.language-game-top p{margin:0;color:#d6e8df;font-size:12px}
.language-game-stats{display:flex;gap:9px;flex-shrink:0}
.language-game-stats div{display:grid;justify-items:center;gap:3px;min-width:64px;padding:11px 9px;border:1px solid #ffffff25;border-radius:13px;background:#ffffff12}
.language-game-stats svg{width:17px;height:17px;color:#f3bd69}.language-game-stats strong{font-size:18px}.language-game-stats small{color:#d2e4dc;font-size:9px}
.language-course-bar{display:flex;align-items:end;gap:18px;margin:17px 0 28px;padding:15px 17px;border:1px solid var(--line,#e0e8e5);border-radius:14px;background:var(--surface,#fff)}
.language-course-bar label{display:grid;gap:6px;min-width:200px}.language-course-bar label span,.language-course-progress span{color:var(--muted,#82918f);font-size:9px;font-weight:800;letter-spacing:.1em}
.language-course-bar select{padding:8px 10px;border:1px solid var(--line,#dfe8e4);border-radius:9px;background:var(--surface,#fff);color:var(--ink,#294552);font:inherit;font-size:12px}
.language-course-progress{flex:1;min-width:90px}.language-course-progress>div:first-child{display:flex;justify-content:space-between;margin-bottom:8px}.language-course-progress b{font-size:11px;color:var(--ink,#294552)}
.language-progress-track,.language-lesson-progress>div{height:8px;overflow:hidden;border-radius:20px;background:#e8efeb}.language-progress-track i,.language-lesson-progress i{display:block;height:100%;border-radius:20px;background:linear-gradient(90deg,#65a87c,#2d8062);transition:width .35s ease}
.language-pack-btn,.language-completion>button{display:flex;align-items:center;justify-content:center;gap:7px;padding:10px 13px;border:0;border-radius:10px;background:#e9f3ec;color:#285d48;font-size:11px;font-weight:800;cursor:pointer}
.language-path-heading{display:flex;align-items:end;justify-content:space-between;margin-bottom:10px}.language-path-heading h2{margin:5px 0;font-size:22px}.language-path-heading p{margin:0;color:var(--muted,#82918f);font-size:11px}
.language-reset-btn{display:flex;align-items:center;gap:5px;padding:7px 9px;border:1px solid var(--line,#e2e9e6);border-radius:8px;background:var(--surface,#fff);color:var(--muted,#7a8c88);font-size:10px;cursor:pointer}
.language-path-wrap{position:relative;max-width:720px;margin:0 auto;padding:8px 10px 20px}
.language-path-line{position:absolute;top:36px;bottom:46px;left:50%;width:8px;transform:translateX(-50%);border-radius:9px;background:repeating-linear-gradient(to bottom,#d9e8df 0 13px,transparent 13px 23px)}
.language-path-row{position:relative;display:grid;grid-template-columns:1fr 110px 1fr;align-items:center;min-height:145px}
.language-path-row.left .language-unit-meta{grid-column:1;text-align:right;align-items:flex-end}.language-path-row.left .language-unit-node{grid-column:2;grid-row:1}.language-path-row.left .language-unit-xp{grid-column:3}
.language-path-row.right .language-unit-meta{grid-column:3;grid-row:1;text-align:left;align-items:flex-start}.language-path-row.right .language-unit-node{grid-column:2;grid-row:1}.language-path-row.right .language-unit-xp{grid-column:1;grid-row:1;justify-self:end}
.language-unit-meta{display:flex;flex-direction:column;gap:5px;padding:12px}.language-unit-meta small{color:#7a9a87;font-size:9px;font-weight:900;letter-spacing:.13em}.language-unit-meta strong{font-size:15px}.language-unit-meta span{color:var(--muted,#84928e);font-size:10px}.language-unit-meta em{display:flex;align-items:center;gap:4px;color:#39815e;font-size:10px;font-style:normal;font-weight:800}
.language-unit-node{position:relative;z-index:1;display:grid;place-items:center;width:76px;height:76px;justify-self:center;border:5px solid #e6efe9;border-radius:50%;background:#fff;color:#396b53;box-shadow:0 5px 0 #cbdcd0,0 8px 18px #264b3512;font-size:30px;cursor:pointer;transition:transform .18s,box-shadow .18s}
.language-unit-node:hover:not(:disabled){transform:translateY(-4px);box-shadow:0 9px 0 #cbdcd0,0 13px 20px #264b3520}.language-unit-node.active{border-color:#b6dfc4;background:#4c9b6e;color:white;box-shadow:0 6px 0 #347b53,0 9px 20px #264b3522}.language-unit-node.done{border-color:#c6e8d0;background:#e5f4e9;color:#2b8852}.language-unit-node.locked{border-color:#e8ecea;background:#f1f3f2;color:#a9b3ae;cursor:not-allowed;box-shadow:0 5px 0 #dce2de}
.language-unit-node i{position:absolute;inset:-10px;border:2px dashed #77b58c;border-radius:50%;animation:language-pulse 2.2s infinite}
@keyframes language-pulse{0%,100%{transform:scale(.95);opacity:.5}50%{transform:scale(1.07);opacity:1}}
.language-unit-xp{display:flex;align-items:center;gap:4px;color:#a27a35;font-size:10px;font-weight:800}.language-unit-xp svg{color:#e1b34d}
.language-quest-footer{display:flex;align-items:center;gap:10px;max-width:680px;margin:8px auto 0;padding:13px 15px;border-radius:12px;background:#eff6f0;color:#577463;font-size:11px;line-height:1.5}.language-quest-footer svg{flex-shrink:0;color:#5a9a71}
.language-lesson-screen{max-width:700px;margin:0 auto 36px;min-height:450px}
.language-lesson-toolbar{display:flex;align-items:center;gap:13px;margin:10px 0 34px}.language-lesson-toolbar>button{border:0;background:none;color:var(--muted,#82918f);font-size:11px;font-weight:700;cursor:pointer}.language-lesson-progress{display:flex;align-items:center;gap:10px;flex:1}.language-lesson-progress>div{height:9px;flex:1;overflow:hidden;border-radius:10px;background:#e8efeb}.language-lesson-progress span{color:var(--muted,#82918f);font-size:10px;white-space:nowrap}.language-hearts{display:flex;gap:3px}
.language-question-card{padding:25px 24px 28px;border:1px solid var(--line,#e2e9e6);border-radius:19px;background:var(--surface,#fff);box-shadow:0 12px 35px #244d3610;animation:language-card-in .28s ease both}
@keyframes language-card-in{from{opacity:0;transform:translateY(9px)}to{opacity:1;transform:translateY(0)}}
.language-question-card h2{margin:12px 0 22px;font-size:23px;letter-spacing:-.025em}
.language-prompt-word{display:flex;align-items:center;justify-content:center;gap:13px;min-height:100px;margin-bottom:19px;border-radius:14px;background:#eff6f0;color:#285d48;font-size:27px;font-weight:900}
.language-prompt-word button{display:grid;place-items:center;width:34px;height:34px;border:1px solid #d2e5d8;border-radius:50%;background:white;color:#3f8a62;cursor:pointer}
.language-answer-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.language-answer-grid button{min-height:54px;padding:12px;border:2px solid var(--line,#e3eae6);border-bottom-width:4px;border-radius:12px;background:var(--surface,#fff);color:var(--ink,#34525c);font-size:13px;font-weight:750;cursor:pointer;transition:background .15s,border-color .15s}.language-answer-grid button:hover:not(:disabled){border-color:#8cbaa0;background:#f5faf6}.language-answer-grid button.correct{border-color:#64ae7b;background:#eaf6ed;color:#286d45}.language-answer-grid button.incorrect{border-color:#e18b83;background:#fff0ef;color:#a64640}
.language-answer-feedback{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:18px;padding:14px;border-radius:12px}.language-answer-feedback.correct{background:#eaf6ed;color:#286d45}.language-answer-feedback.wrong{background:#fff2e9;color:#9b6039}.language-answer-feedback>div{display:grid;gap:4px}.language-answer-feedback b{font-size:13px}.language-answer-feedback span{font-size:10px}.language-answer-feedback button{display:flex;align-items:center;gap:4px;padding:9px 11px;border:0;border-radius:9px;background:#2f7854;color:#fff;font-size:10px;font-weight:800;white-space:nowrap;cursor:pointer}
.language-completion{display:flex;flex-direction:column;align-items:center;padding:50px 20px;text-align:center;border:1px solid var(--line,#e2e9e6);border-radius:20px;background:var(--surface,#fff)}.language-completion-medal{display:grid;place-items:center;width:92px;height:92px;margin-bottom:18px;border-radius:50%;background:#fff2ce;color:#c18a24;box-shadow:0 7px 0 #f0dfb7}.language-completion h2{margin:9px 0;font-size:30px}.language-completion p{color:var(--muted,#82918f);font-size:12px}.language-earned-xp{display:flex;align-items:center;gap:6px;margin:12px 0 20px;color:#aa7a25;font-weight:900}.language-completion>button{background:#2f7854;color:#fff}
.language-tools-section{margin:35px 0 20px;padding-top:20px;border-top:1px solid var(--line,#e2e9e6)}.language-tools-section h2{margin:5px 0;font-size:19px}.language-tools-section p{margin:0 0 14px;color:var(--muted,#82918f);font-size:11px}.language-tools-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.language-tools-grid a{display:grid;grid-template-columns:1fr auto;align-items:center;gap:4px 8px;padding:13px;border:1px solid var(--line,#e2e9e6);border-radius:11px;color:var(--ink,#294552);text-decoration:none;background:var(--surface,#fff)}.language-tools-grid a strong{font-size:11px}.language-tools-grid a span{grid-column:1;color:var(--muted,#84928e);font-size:9px}.language-tools-grid a svg{grid-column:2;grid-row:1/3;color:#71927e}.language-tools-grid a:hover{border-color:#8db79b;background:#f5faf6}
@media(max-width:760px){.language-game-top{align-items:flex-start;flex-direction:column}.language-game-stats{width:100%;justify-content:space-between}.language-course-bar{align-items:stretch;flex-direction:column;gap:12px}.language-course-bar label{min-width:0}.language-pack-btn{width:100%}.language-tools-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:480px){.language-game-top{padding:21px}.language-path-row{grid-template-columns:1fr 82px 1fr;min-height:128px}.language-unit-node{width:65px;height:65px;font-size:25px}.language-unit-meta{padding:7px}.language-unit-meta strong{font-size:12px}.language-unit-meta span{font-size:9px}.language-unit-xp{font-size:8px}.language-question-card{padding:20px 14px}.language-question-card h2{font-size:19px}.language-answer-grid{gap:8px}.language-answer-grid button{min-height:50px;padding:8px;font-size:11px}.language-lesson-toolbar{gap:7px}.language-hearts{gap:0}.language-tools-grid{grid-template-columns:1fr}}

```


---

## FILE: `src/LanguageLearning.tsx`

```tsx
import { useMemo, useState } from 'react';
import { Award, BookOpen, Check, CheckCircle2, ChevronRight, Download, Flame, Heart, LockKeyhole, RotateCcw, Sparkles, Star, Volume2, Zap } from 'lucide-react';
import './LanguageLearning.css';
import FluencyStudio from './FluencyStudio';

type Lang = 'rw'|'sw'|'fr'|'es'|'zh-CN';
const languages = [
 {code:'rw' as const,name:'Kinyarwanda',native:'Ikinyarwanda',flag:'🇷🇼',color:'#287b55',greeting:'Muraho'},
 {code:'sw' as const,name:'Swahili',native:'Kiswahili',flag:'🌍',color:'#2584a0',greeting:'Habari'},
 {code:'fr' as const,name:'French',native:'Français',flag:'🇫🇷',color:'#536cbb',greeting:'Bonjour'},
 {code:'es' as const,name:'Spanish',native:'Español',flag:'🇪🇸',color:'#c47a31',greeting:'Hola'},
 {code:'zh-CN' as const,name:'Chinese',native:'中文',flag:'🇨🇳',color:'#bf5148',greeting:'你好'},
];
const meanings: Record<string,string> = {greeting:'Hello',thanks:'Thank you',please:'Please',yes:'Yes',no:'No',goodbye:'Goodbye',morning:'Good morning',water:'Water',book:'Book',school:'School',teacher:'Teacher',student:'Student',learn:'To learn',help:'Help',today:'Today',tomorrow:'Tomorrow',family:'Family',friend:'Friend',food:'Food',home:'Home',question:'Question',answer:'Answer'};
const keys=Object.keys(meanings);
const units: Record<Exclude<Lang,'en'>,Record<string,string>> = {
 rw:{greeting:'Muraho',thanks:'Murakoze',please:'Nyamuneka',yes:'Yego',no:'Oya',goodbye:'Murabeho',morning:'Mwaramutse',water:'Amazi',book:'Igitabo',school:'Ishuri',teacher:'Umwarimu',student:'Umunyeshuri',learn:'Kwiga',help:'Ubufasha',today:'Uyu munsi',tomorrow:'Ejo',family:'Umuryango',friend:'Inshuti',food:'Ibiryo',home:'Urugo',question:'Ikibazo',answer:'Igisubizo'},
 sw:{greeting:'Jambo',thanks:'Asante',please:'Tafadhali',yes:'Ndiyo',no:'Hapana',goodbye:'Kwaheri',morning:'Habari za asubuhi',water:'Maji',book:'Kitabu',school:'Shule',teacher:'Mwalimu',student:'Mwanafunzi',learn:'Kujifunza',help:'Msaada',today:'Leo',tomorrow:'Kesho',family:'Familia',friend:'Rafiki',food:'Chakula',home:'Nyumbani',question:'Swali',answer:'Jibu'},
 fr:{greeting:'Bonjour',thanks:'Merci',please:'S’il vous plaît',yes:'Oui',no:'Non',goodbye:'Au revoir',morning:'Bonjour',water:'Eau',book:'Livre',school:'École',teacher:'Enseignant',student:'Élève',learn:'Apprendre',help:'Aide',today:'Aujourd’hui',tomorrow:'Demain',family:'Famille',friend:'Ami',food:'Nourriture',home:'Maison',question:'Question',answer:'Réponse'},
 es:{greeting:'Hola',thanks:'Gracias',please:'Por favor',yes:'Sí',no:'No',goodbye:'Adiós',morning:'Buenos días',water:'Agua',book:'Libro',school:'Escuela',teacher:'Docente',student:'Estudiante',learn:'Aprender',help:'Ayuda',today:'Hoy',tomorrow:'Mañana',family:'Familia',friend:'Amigo / amiga',food:'Comida',home:'Casa',question:'Pregunta',answer:'Respuesta'},
 'zh-CN':{greeting:'你好',thanks:'谢谢',please:'请',yes:'是的',no:'不',goodbye:'再见',morning:'早上好',water:'水',book:'书',school:'学校',teacher:'老师',student:'学生',learn:'学习',help:'帮助',today:'今天',tomorrow:'明天',family:'家庭',friend:'朋友',food:'食物',home:'家',question:'问题',answer:'答案'}
};
const resources=[{name:'Duolingo',desc:'Gamified bite-sized lessons',url:'https://www.duolingo.com/'},{name:'Forvo',desc:'Native-speaker pronunciation',url:'https://forvo.com/'},{name:'Wiktionary',desc:'Dictionary and word forms',url:'https://www.wiktionary.org/'},{name:'Google Translate',desc:'Translation and speech',url:'https://translate.google.com/'},{name:'Anki',desc:'Spaced-repetition flashcards',url:'https://apps.ankiweb.net/'},{name:'Language Transfer',desc:'Free audio courses',url:'https://www.languagetransfer.org/'}];
const courseUnits=[{title:'First words',sub:'Greetings and introductions',icon:'👋',words:['greeting','thanks','please','yes','no']},{title:'Everyday life',sub:'People, places and things',icon:'🏡',words:['home','family','friend','food','water']},{title:'At school',sub:'Learning and the classroom',icon:'🎒',words:['school','teacher','student','book','learn']},{title:'Time & questions',sub:'Talk about your day',icon:'⏰',words:['morning','today','tomorrow','question','answer']},{title:'Conversation',sub:'Put your new words to work',icon:'💬',words:['greeting','please','thanks','help','goodbye']}];

const langLabel=(code:Lang)=>languages.find(l=>l.code===code)!;
const targetWord=(lang:Lang,key:string)=>units[lang][key];
function speak(text:string,code:string){if(!('speechSynthesis'in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=code==='zh-CN'?'zh-CN':code==='rw'?'rw-RW':code==='sw'?'sw-KE':code;window.speechSynthesis.speak(u);}
function downloadPack(lang:Lang){
 const l=langLabel(lang);const target=(k:string)=>targetWord(lang,k);
 const rows=keys.map((k,i)=>'<tr><td>'+(i+1)+'</td><td>'+meanings[k]+'</td><td>'+target(k)+'</td></tr>').join('');
 const phrases=[['Hello',target('greeting')],['Thank you',target('thanks')],['Please',target('please')],['Yes / No',target('yes')+' / '+target('no')],['Goodbye',target('goodbye')]];
 const phraseRows=phrases.map(p=>'<tr><td>'+p[0]+'</td><td>'+p[1]+'</td></tr>').join('');
 const html='<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ISOMO '+l.name+' Study Pack</title><style>body{font:16px/1.65 Georgia,serif;max-width:900px;margin:40px auto;padding:0 22px;color:#203849}h1,h2{font-family:Georgia,serif;color:#234f45}table{width:100%;border-collapse:collapse;margin:18px 0}td,th{border:1px solid #d9e2df;padding:9px;text-align:left}th{background:#edf4f0}li{margin:7px 0}a{color:#176b8b}.note{background:#f2f6f4;padding:14px;border-radius:10px}button{padding:10px 14px;border:0;border-radius:8px;background:#234f45;color:white}@media print{button{display:none}body{margin:0}}</style><body><button onclick="window.print()">Print / Save as PDF</button><h1>ISOMO '+l.name+' Learning Pack</h1><p><b>Course:</b> Beginner foundations · <b>Study path:</b> 5 units · <b>Focus:</b> vocabulary, pronunciation, recall and everyday communication.</p><h2>1. Core vocabulary</h2><table><tr><th>#</th><th>English</th><th>'+l.name+'</th></tr>'+rows+'</table><h2>2. Useful expressions</h2><table><tr><th>English</th><th>'+l.name+'</th></tr>'+phraseRows+'</table><h2>3. Five-unit learning path</h2><ol>'+courseUnits.map(u=>'<li><b>'+u.title+'</b> — '+u.sub+'</li>').join('')+'</ol><h2>4. Grammar and communication checklist</h2><ul><li>Learn personal pronouns and forms of address.</li><li>Practise simple present, past and future expressions.</li><li>Build clear everyday sentences.</li><li>Practise asking questions and requesting clarification.</li><li>Study agreement, word order and sound patterns specific to the language.</li></ul><h2>5. Practice tasks</h2><ol><li>Write a five-line self-introduction.</li><li>Translate all 22 words from memory, then check the vocabulary table.</li><li>Record yourself saying ten words and compare with native-speaker examples.</li><li>Write a short dialogue between a learner and a teacher.</li><li>Review after one day, three days and one week.</li></ol><h2>6. Clickable learning tools</h2><ul>'+resources.map(r=>'<li><a href="'+r.url+'" target="_blank" rel="noopener">'+r.name+'</a> — '+r.desc+'</li>').join('')+'</ul><p class="note">Translations and expressions can vary by region and context. Confirm important phrases with a fluent speaker or trusted dictionary. Some language speech voices may not be installed on your device.</p><p>ISOMO Prep Center · Learn with purpose. Lead with confidence.</p></body></html>';
 const blob=new Blob([html],{type:'text/html;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ISOMO-'+l.name.replace(/[^a-z0-9]/gi,'-')+'-Study-Pack.html';a.click();URL.revokeObjectURL(url);
}
export default function LanguageLearning(){
 const [language,setLanguage]=useState<Lang>(()=>{const saved=localStorage.getItem('isomo_learning_language') as Lang|null;return saved&&saved!=='en'&&['rw','sw','fr','es','zh-CN'].includes(saved)?saved:'rw';});
 const [completed,setCompleted]=useState<string[]>(()=>JSON.parse(localStorage.getItem('isomo_language_completed')||'[]'));
 const [xp,setXp]=useState(()=>Number(localStorage.getItem('isomo_language_xp')||0));
 const [streak]=useState(()=>Number(localStorage.getItem('isomo_language_streak')||1));
 const [activeUnit,setActiveUnit]=useState<number|null>(null);
 const [question,setQuestion]=useState(0);const [selected,setSelected]=useState<string|null>(null);const [hearts,setHearts]=useState(5);const [lessonDone,setLessonDone]=useState(false);const [feedback,setFeedback]=useState<'correct'|'wrong'|null>(null);
 const lang=langLabel(language);const unit=activeUnit===null?null:courseUnits[activeUnit];const lessonKeys=unit?.words||[];const current=lessonKeys[question]||'greeting';const choices=useMemo(()=>{const correct=targetWord(language,current);const distractors=keys.filter(k=>k!==current).map(k=>targetWord(language,k));const unique=Array.from(new Set(distractors)).filter(x=>x!==correct);const shuffled=unique.sort(()=>Math.random()-.5).slice(0,3);return [...shuffled,correct].sort(()=>Math.random()-.5);},[current,language]);
 const progress=courseUnits.filter((_,i)=>completed.includes(language+':'+i)).length;
 const selectLanguage=(code:Lang)=>{setLanguage(code);localStorage.setItem('isomo_learning_language',code);setActiveUnit(null);setQuestion(0);setSelected(null);setFeedback(null);setLessonDone(false);setHearts(5);};
 const startLesson=(i:number)=>{setActiveUnit(i);setQuestion(0);setSelected(null);setFeedback(null);setLessonDone(false);setHearts(5);};
 const answer=(value:string)=>{if(selected||feedback)return;setSelected(value);if(value===targetWord(language,current)){setFeedback('correct');setXp(v=>{const n=v+10;localStorage.setItem('isomo_language_xp',String(n));return n;});}else{setFeedback('wrong');setHearts(v=>Math.max(0,v-1));}};
 const next=()=>{if(question<lessonKeys.length-1){setQuestion(v=>v+1);setSelected(null);setFeedback(null);}else{const id=language+':'+activeUnit!;const nextCompleted=completed.includes(id)?completed:[...completed,id];setCompleted(nextCompleted);localStorage.setItem('isomo_language_completed',JSON.stringify(nextCompleted));setXp(v=>{const n=v+50;localStorage.setItem('isomo_language_xp',String(n));return n;});setLessonDone(true);}};
 const backToPath=()=>{setActiveUnit(null);setSelected(null);setFeedback(null);setLessonDone(false);};
 const resetProgress=()=>{if(!window.confirm('Reset language course progress on this device?'))return;const rest=completed.filter(x=>!x.startsWith(language+':'));setCompleted(rest);localStorage.setItem('isomo_language_completed',JSON.stringify(rest));};
 return <div className="page language-learning-page">
  <div className="language-game-top"><div><span className="language-eyebrow">ISOMO LANGUAGE QUEST</span><h1>Learn languages through English.</h1><p>English is the reference language for every course. Choose a target language, follow the path and build confidence step by step.</p></div><div className="language-game-stats"><div><Flame/><strong>{streak}</strong><small>day streak</small></div><div><Zap/><strong>{xp}</strong><small>total XP</small></div><div><Heart/><strong>{hearts}</strong><small>hearts</small></div></div></div>
  <div className="language-course-bar"><label><span>YOUR COURSE</span><select value={language} onChange={e=>selectLanguage(e.target.value as Lang)}>{languages.map(l=><option key={l.code} value={l.code}>{l.flag} {l.name} · {l.native}</option>)}</select></label><div className="language-course-progress"><div><span>Course progress</span><b>{progress}/{courseUnits.length} units</b></div><div className="language-progress-track"><i style={{width:(progress/courseUnits.length*100)+'%'}}/></div></div><button className="language-pack-btn" onClick={()=>downloadPack(language)}><Download size={16}/> Study pack</button></div>
  {activeUnit===null?<><div className="language-path-heading"><div><span className="language-eyebrow">LEARNING PATH</span><h2>{lang.flag} {lang.name} course</h2><p>English is the reference language throughout. Read the English prompt and choose its correct translation.</p></div><button className="language-reset-btn" onClick={resetProgress}><RotateCcw size={14}/> Reset course</button></div><div className="language-path-wrap"><div className="language-path-line"/>{courseUnits.map((u,i)=>{const done=completed.includes(language+':'+i);const locked=i>0&&!completed.includes(language+':'+(i-1));const active=!locked&&!done;return <div className={'language-path-row '+(i%2?'right':'left')} key={u.title}><div className="language-unit-meta"><small>UNIT {String(i+1).padStart(2,'0')}</small><strong>{u.title}</strong><span>{u.sub}</span>{done&&<em><CheckCircle2 size={13}/> Completed</em>}</div><button disabled={locked} className={'language-unit-node '+(done?'done':active?'active':'locked')} onClick={()=>startLesson(i)} aria-label={u.title+(locked?' locked':'')}><span>{done?<Check size={28}/>:locked?<LockKeyhole size={24}/>:u.icon}</span>{active&&<i/>}</button><div className="language-unit-xp"><Star size={13}/> +50 XP</div></div>;})}</div><div className="language-quest-footer"><Sparkles/><span><b>Tip:</b> Practise a little every day. Repeating short lessons helps new words stick.</span></div></>:<div className="language-lesson-screen">
   <div className="language-lesson-toolbar"><button onClick={backToPath}>← Exit lesson</button><div className="language-lesson-progress"><div><i style={{width:(lessonDone?100:(question/lessonKeys.length)*100)+'%'}}/></div><span>{lessonDone?'Complete':question+1+' / '+lessonKeys.length}</span></div><div className="language-hearts">{Array.from({length:5},(_,i)=><Heart key={i} fill={i<hearts?'#ed7774':'none'} color={i<hearts?'#ed7774':'#c5ced0'} size={19}/>)}</div></div>
   {lessonDone?<div className="language-completion"><div className="language-completion-medal"><Award size={48}/></div><span className="language-eyebrow">LEVEL COMPLETE</span><h2>Brilliant work!</h2><p>You finished {unit?.title}. Every lesson makes you stronger.</p><div className="language-earned-xp"><Zap/> +50 XP earned</div><button onClick={backToPath}>Continue learning <ChevronRight size={17}/></button></div>:<div className="language-question-card"><span className="language-eyebrow">{unit?.icon} {unit?.title} · WORD {question+1} OF {lessonKeys.length}</span><h2>Choose the correct {lang.name} translation.</h2><div className="language-prompt-word">{meanings[current]}<button onClick={()=>speak(meanings[current],'en')} aria-label="Hear prompt"><Volume2 size={18}/></button></div><div className="language-answer-grid">{choices.map(choice=><button key={choice} disabled={!!feedback} className={feedback&&choice===targetWord(language,current)?'correct':feedback==='wrong'&&choice===selected?'incorrect':''} onClick={()=>answer(choice)}>{choice}</button>)}</div>{feedback&&<div className={'language-answer-feedback '+feedback}><div><b>{feedback==='correct'?'Excellent!':'Not quite!'}</b><span>{feedback==='correct'?'You earned 10 XP.': 'Correct answer: '+targetWord(language,current)+' ('+meanings[current]+'). '+(hearts===0?'You are out of hearts. You can still continue practising.':'Try the next word!')}</span></div><button onClick={next}>{question===lessonKeys.length-1?'Finish lesson':'Continue'} <ChevronRight size={17}/></button></div>}</div>}
  </div>}
  <FluencyStudio />
  <section className="language-tools-section"><div><span className="language-eyebrow">EXTRA PRACTICE</span><h2>Keep your learning streak alive</h2><p>Explore trusted tools for pronunciation, dictionaries and extra practice.</p></div><div className="language-tools-grid">{resources.map(r=><a key={r.name} href={r.url} target="_blank" rel="noreferrer"><strong>{r.name}</strong><span>{r.desc}</span><ChevronRight size={15}/></a>)}</div></section>
 </div>;
}

```


---

## FILE: `src/LearningToolkit.tsx`

```tsx
import { useEffect, useMemo, useState } from 'react';
import { Activity, BookOpen, Brain, CalendarCheck, CheckCircle2, Download, Languages, MonitorDown, RotateCcw, Settings2, Target, Volume2 } from 'lucide-react';

type Props = { user:any; progress:Record<string,number>; history:any[]; onPractice:(skill?:string)=>void };
const reviewSeeds = [
 {term:'coherent',meaning:'clear, logical and well organised',example:'Her argument was coherent and supported by evidence.'},
 {term:'substantial',meaning:'large in amount, value or importance',example:'The study provides substantial evidence.'},
 {term:'mitigate',meaning:'to make something less severe or harmful',example:'Early intervention can mitigate learning difficulties.'},
 {term:'inevitable',meaning:'certain to happen; unavoidable',example:'Some changes are inevitable during development.'},
 {term:'plausible',meaning:'reasonable and likely to be true',example:'The researcher proposed a plausible explanation.'}
];
const guidance:any = {
 en:{adaptive:'Your next best practice',mistakes:'Mistake bank',revision:'Smart revision',courses:'Guided video courses',offline:'Offline study pack',attendance:'Study participation',access:'Accessibility and language',parent:'Share a progress report',tip:'Practice recommendations are based on your recorded results, not an official DET prediction.'},
 rw:{adaptive:'Imyitozo ikurikira ikubereye',mistakes:'Amakosa wakoze',revision:'Isubiramo ryubwenge',courses:'Amasomo ya videwo',offline:'Amasomo yo kwiga udafite interineti',attendance:'Uko witabira kwiga',access:'Uburyo bwo koroshya kwiga n’indimi',parent:'Sangiza raporo y’iterambere',tip:'Ibi ni ibyifashishwa mu myitozo, si amanota yemewe ya DET.'},
 fr:{adaptive:'Votre prochain exercice conseillé',mistakes:'Carnet des erreurs',revision:'Révision intelligente',courses:'Cours vidéo guidés',offline:'Pack de révision hors ligne',attendance:'Participation aux études',access:'Accessibilité et langues',parent:'Partager un rapport de progrès',tip:'Ces recommandations servent à l’entraînement et ne constituent pas un score DET officiel.'}
};
export default function LearningToolkit({user,progress,history,onPractice}:Props){
 const key='isomo_mistakes_'+(user?.userId||'guest');
 const [mistakes,setMistakes]=useState<any[]>(()=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return[]}});
 const [words,setWords]=useState<any[]>(()=>{try{return JSON.parse(localStorage.getItem('isomo_toolkit_words_'+(user?.userId||'guest'))||'[]')}catch{return[]}});
 const [term,setTerm]=useState(''),[meaning,setMeaning]=useState(''),[example,setExample]=useState('');
 const [language,setLanguage]=useState(()=>localStorage.getItem('isomo_language')||'en');
 const [font,setFont]=useState(()=>localStorage.getItem('isomo_font_scale')||'normal');
 const [contrast,setContrast]=useState(()=>localStorage.getItem('isomo_high_contrast')==='true');
 const [reduced,setReduced]=useState(()=>localStorage.getItem('isomo_reduce_motion')==='true');
 const [completed,setCompleted]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem('isomo_course_done')||'[]')}catch{return[]}});
 const [checkins,setCheckins]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem('isomo_checkins_'+(user?.userId||'guest'))||'[]')}catch{return[]}});
 const [msg,setMsg]=useState('');
 const t=guidance[language]||guidance.en;
 useEffect(()=>{try{setMistakes(JSON.parse(localStorage.getItem(key)||'[]'))}catch{}},[key]);
 const skills=[['Reading','Reading'],['Listening','Listening'],['Writing','Writing'],['Speaking','Speaking']];
 const ranked=skills.map(([id,label])=>{const matches=Object.entries(progress).filter(([k,v])=>{const key=k.toLowerCase();const belongs=id==='Reading'?/(read|interactive-reading)/.test(key):id==='Listening'?/listen/.test(key):id==='Writing'?/write/.test(key):/speak/.test(key);return belongs&&Number(v)>0});const score=matches.length?Math.round(matches.reduce((n,[,v])=>n+Number(v),0)/matches.length):Number(progress[id.toLowerCase()]??progress[id]??0);return {id,label,score}}).sort((a,b)=>a.score-b.score);
 const weak=ranked[0];
 const avg=history.length?Math.round(history.reduce((n:any,x:any)=>n+(Number(x.overall)||0),0)/history.length):0;
 const today=new Date().toLocaleDateString('en-CA');
 const due=words.filter(w=>(w.dueAt||0)<=Date.now());
 const saveWords=(next:any[])=>{setWords(next);localStorage.setItem('isomo_toolkit_words_'+(user?.userId||'guest'),JSON.stringify(next))};
 const addWord=()=>{if(!term.trim()||!meaning.trim())return;saveWords([{id:crypto.randomUUID(),term:term.trim(),meaning:meaning.trim(),example,dueAt:Date.now(),interval:0},...words]);setTerm('');setMeaning('');setExample('')};
 const review=(w:any,known:boolean)=>saveWords(words.map(x=>x.id===w.id?{...x,interval:known?Math.min(30,(x.interval||0)*2||1):1,dueAt:Date.now()+(known?Math.min(30,(x.interval||0)*2||1):1)*86400000}:x));
 const checkin=()=>{if(checkins.includes(today))return;const next=[today,...checkins];setCheckins(next);localStorage.setItem('isomo_checkins_'+(user?.userId||'guest'),JSON.stringify(next));apiActivity()};
 const apiActivity=()=>{try{window.dispatchEvent(new CustomEvent('isomo-study-checkin',{detail:{date:today}}))}catch{}};
 const markMistake=(m:any)=>{const next=mistakes.filter(x=>x.id!==m.id);setMistakes(next);localStorage.setItem(key,JSON.stringify(next));};
 const courses=[{id:'vocab',title:'Academic vocabulary in context',detail:'Learn word families, collocations and meaning from context.',url:'https://www.youtube.com/results?search_query=academic+English+vocabulary+in+context+lesson'},{id:'read',title:'Reading for inference and evidence',detail:'Practise main ideas, inference and selecting supporting evidence.',url:'https://www.youtube.com/results?search_query=advanced+English+reading+inference+evidence+lesson'},{id:'listen',title:'Listening across accents',detail:'Build comprehension at natural speed with varied English accents.',url:'https://www.youtube.com/results?search_query=advanced+English+listening+different+accents+lesson'},{id:'write',title:'Academic writing and cohesion',detail:'Improve paragraph development, grammar and transitions.',url:'https://www.youtube.com/results?search_query=academic+English+writing+cohesion+grammar+lesson'},{id:'speak',title:'Fluency and pronunciation',detail:'Practise clear speech, pacing, stress and organised responses.',url:'https://www.youtube.com/results?search_query=English+speaking+fluency+pronunciation+practice'}];
 const toggleCourse=(id:string)=>{const next=completed.includes(id)?completed.filter(x=>x!==id):[...completed,id];setCompleted(next);localStorage.setItem('isomo_course_done',JSON.stringify(next))};
 const offlinePack=()=>{const html='<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ISOMO Offline English Study Pack</title><style>body{font:16px Arial;max-width:850px;margin:35px auto;padding:0 18px;color:#183b3b;line-height:1.7}h1,h2{color:#087f78}.card{border:1px solid #dce8e2;border-radius:12px;padding:16px;margin:14px 0}li{margin:8px 0}</style><h1>ISOMO Academy · Offline English Study Pack</h1><p>Saved for independent study. Your online account and score reports require internet access.</p>'+reviewSeeds.map((w:any)=>'<div class="card"><h2>'+w.term+'</h2><p>'+w.meaning+'</p><i>'+w.example+'</i></div>').join('')+'<div class="card"><h2>Reading drill</h2><p>Read: Community libraries now provide digital access, language classes and quiet study spaces. These services help residents participate in lifelong learning.</p><ol><li>What is the main idea?</li><li>Which detail supports the main idea?</li><li>What does lifelong learning mean in this context?</li></ol></div><div class="card"><h2>Writing drill</h2><p>Write 120–150 words explaining whether practical experience is as important as formal education. Give a reason and a relevant example.</p></div><div class="card"><h2>Speaking drill</h2><p>Speak for 60–90 seconds: Describe a skill you learned outside the classroom and explain how it changed your approach to challenges.</p></div><div class="card"><h2>Listening drill</h2><p>Read the sentence aloud or ask someone to read it once: “The research findings were presented at an international conference last week.” Then write what you heard.</p></div><p>These are original study activities, not official DET questions or score predictions.</p></html>';const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));a.download='ISOMO-Offline-Study-Pack.html';a.click();URL.revokeObjectURL(a.href);setMsg('Your offline study pack has been downloaded. Open the HTML file even when offline.')};
 const shareReport=()=>{const rows=ranked.map(x=>'<tr><td>'+x.label+'</td><td>'+x.score+'%</td></tr>').join('');const w=window.open('','_blank');if(!w){setMsg('Allow pop-ups to print or save your progress report as PDF.');return;}w.document.write('<html><head><title>ISOMO learner progress</title><style>body{font:14px Arial;padding:30px;color:#183b3b}h1{color:#087f78}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd8d5;padding:10px;text-align:left}</style></head><body><h1>ISOMO Academy · DET Prep</h1><h2>Learning progress report</h2><p>Student: '+String(user?.name||'Learner').replace(/[<>]/g,'')+'</p><p>Generated: '+new Date().toLocaleDateString()+'</p><p>Practice reports completed: '+history.length+' · Average practice estimate: '+avg+'/160</p><table><tr><th>Skill</th><th>Recorded progress</th></tr>'+rows+'</table><p>Study days recorded on this device: '+checkins.length+'</p><p>This is a learning progress summary, not an official DET score report.</p><p>Shared by the learner with their parent or guardian.</p><script>window.onload=()=>window.print()</script></body></html>');w.document.close()};
 const setPref=(name:string,value:string)=>{localStorage.setItem(name,value);if(name==='isomo_font_scale')setFont(value);if(name==='isomo_high_contrast')setContrast(value==='true');if(name==='isomo_reduce_motion')setReduced(value==='true');if(name==='isomo_language')setLanguage(value)};
 return <div className={'page learning-toolkit '+(contrast?'access-contrast':'')} style={{fontSize:font==='large'?'18px':font==='small'?'13px':'15px',scrollBehavior:reduced?'auto':'smooth'}}>
 <div className="page-intro"><div className="eyebrow dark">ISOMO LEARNING IMPROVEMENT CENTRE</div><h1>Learn smarter. Improve every week.</h1><p>{t.tip}</p></div>
 {msg&&<div className="note-box">{msg}<button className="btn outline" onClick={()=>setMsg('')}>Dismiss</button></div>}
 <section className="toolkit-feature"><div><div className="eyebrow dark">{t.adaptive.toUpperCase()}</div><h2>{weak&&weak.score?weak.label+' needs the most attention':'Start with a balanced skills diagnostic'}</h2><p>{weak&&weak.score?'Your lowest recorded skill is '+weak.label+' ('+weak.score+'%). Begin with a focused activity, then revisit it after reviewing feedback.':'As you complete practice activities, this space will recommend which skill to work on next.'}</p><button className="btn primary" onClick={()=>onPractice(weak?.id)}><Target size={16}/> Practise recommended skill</button></div><div className="toolkit-score"><strong>{avg||'—'}</strong><span>Average practice estimate /160</span></div></section>
 <div className="toolkit-grid">
 <section className="panel"><div className="eyebrow dark">{t.mistakes.toUpperCase()}</div><h3>Turn mistakes into progress</h3><p>Incorrect mock-test responses scoring below 70% are saved on this device for review.</p>{mistakes.length?<div className="mistake-list">{mistakes.slice(0,12).map((m:any)=><article className="mistake-card" key={m.id}><strong>{m.type} · {m.area}</strong><p>{m.question}</p><small>Your response: {m.response||'No response'} </small><small>Review focus: {m.expected||'Revisit the relevant lesson and try again.'}</small><button className="btn outline" onClick={()=>markMistake(m)}>Mark reviewed</button></article>)}</div>:<p className="empty-state">No saved mistakes yet. Complete a mock practice and review any difficult answers here.</p>}</section>
 <section className="panel"><div className="eyebrow dark">{t.revision.toUpperCase()}</div><h3>Vocabulary spaced repetition</h3><p>Save new words and revisit them on an expanding schedule.</p><div className="teacher-grid"><input className="teacher-input" value={term} onChange={e=>setTerm(e.target.value)} placeholder="Word or phrase"/><input className="teacher-input" value={meaning} onChange={e=>setMeaning(e.target.value)} placeholder="Meaning"/><input className="teacher-input" value={example} onChange={e=>setExample(e.target.value)} placeholder="Example sentence"/></div><button className="btn primary" onClick={addWord}>Add to revision list</button><div className="eyebrow dark" style={{marginTop:18}}>{due.length} WORDS DUE</div>{due.slice(0,8).map(w=><div className="subscore" key={w.id}><div><strong>{w.term}</strong><p>{w.meaning}</p><small>{w.example}</small></div><button className="btn outline" onClick={()=>review(w,false)}>Again</button><button className="btn outline" onClick={()=>review(w,true)}>Remembered</button></div>)}{words.length===0&&<p>Your personal revision list is empty.</p>}</section>
 <section className="panel"><div className="eyebrow dark">{t.courses.toUpperCase()}</div><h3>Learn with short guided lessons</h3><p>Choose a topic, watch a lesson, then practise it in ISOMO.</p>{courses.map(c=><div className="course-row" key={c.id}><div><strong>{c.title}</strong><p>{c.detail}</p><a href={c.url} target="_blank" rel="noreferrer">Find video lessons ↗</a></div><label><input type="checkbox" checked={completed.includes(c.id)} onChange={()=>toggleCourse(c.id)}/> Completed</label></div>)}</section>
 <section className="panel"><div className="eyebrow dark">{t.offline.toUpperCase()}</div><h3>Take selected learning materials with you</h3><p>Download a self-contained set of original reading, writing, listening, speaking and vocabulary exercises. It opens without an internet connection. Online assessments and cloud sync still require connectivity.</p><button className="btn primary" onClick={offlinePack}><MonitorDown size={16}/> Download offline study pack</button></section>
 <section className="panel"><div className="eyebrow dark">{t.attendance.toUpperCase()}</div><h3>Build a consistent study habit</h3><p>Record a study day when you complete at least one focused learning activity.</p><div className="overall-score"><strong>{checkins.length}</strong><span>study days recorded on this device</span></div><button className="btn primary" onClick={checkin} disabled={checkins.includes(today)}><CalendarCheck size={16}/>{checkins.includes(today)?'Today recorded':'Record today’s study session'}</button><p>Teachers can use submitted practice activity to monitor participation. This personal check-in is not formal school attendance.</p></section>
 <section className="panel"><div className="eyebrow dark">{t.access.toUpperCase()}</div><h3>Make learning comfortable</h3><div className="setting-row"><label>Interface language</label><select className="teacher-input" value={language} onChange={e=>setPref('isomo_language',e.target.value)}><option value="en">English</option><option value="rw">Kinyarwanda guidance</option><option value="fr">French guidance</option></select></div><div className="setting-row"><label>Text size</label><select className="teacher-input" value={font} onChange={e=>setPref('isomo_font_scale',e.target.value)}><option value="small">Small</option><option value="normal">Normal</option><option value="large">Large</option></select></div><div className="setting-row"><label>High contrast</label><input type="checkbox" checked={contrast} onChange={e=>setPref('isomo_high_contrast',String(e.target.checked))}/></div><div className="setting-row"><label>Reduce motion</label><input type="checkbox" checked={reduced} onChange={e=>setPref('isomo_reduce_motion',String(e.target.checked))}/></div><p>Language settings provide translated guidance in this toolkit. DET practice responses remain in English.</p></section>
 <section className="panel"><div className="eyebrow dark">{t.parent.toUpperCase()}</div><h3>Share your progress with someone supporting you</h3><p>Create a printable summary you can save as PDF or share with a parent, guardian or mentor. You decide who receives it.</p><button className="btn primary" onClick={shareReport}><Download size={16}/> Generate shareable PDF report</button></section>
 </div></div>;
}

```


---

## FILE: `src/MotivationHub.tsx`

```tsx
import { useEffect, useState } from 'react';
import { api } from './lib';
import { Flame, Users, Sparkles, X } from 'lucide-react';
type VisitData={lastDay:string;streak:number;best:number;visits:number;invites:number;rewards:number[]};
const rewards=[{day:7,icon:'🥉',title:'Consistency Star'},{day:14,icon:'🎁',title:'Two-Week Champion'},{day:21,icon:'🚀',title:'Momentum Master'},{day:30,icon:'👑',title:'ISOMO Legend'}];
const dayKey=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kigali'}).format(new Date());
export default function MotivationHub({userId,name}:{userId:string;name:string}){
 const storageKey='isomo_motivation_'+userId,today=dayKey();
 const [data,setData]=useState<VisitData>({lastDay:'',streak:0,best:0,visits:0,invites:0,rewards:[]});
 const [ready,setReady]=useState(false),[open,setOpen]=useState(false);
 const dismiss=()=>{try{localStorage.setItem('isomo_motivation_dismissed_'+userId+'_'+today,'1')}catch{}setOpen(false)};
 useEffect(()=>{let active=true;const load=async()=>{let old:VisitData={lastDay:'',streak:0,best:0,visits:0,invites:0,rewards:[]};try{const raw=localStorage.getItem(storageKey);if(raw)old={...old,...JSON.parse(raw)}}catch{}let cloud:any={};try{const r=await api.get('/api/progress');cloud=r.data.progress||{};if(cloud._motivation)old={...old,...cloud._motivation}}catch{}if(!active)return;if(old.lastDay!==today){const yesterday=new Date(Date.now()-86400000).toLocaleDateString('en-CA',{timeZone:'Africa/Kigali'});const streak=old.lastDay===yesterday?old.streak+1:1;old={...old,lastDay:today,streak,best:Math.max(old.best,streak),visits:old.visits+1,rewards:[...new Set([...old.rewards,...rewards.filter(r=>streak>=r.day).map(r=>r.day)])]}}setData(old);setReady(true);try{setOpen(!localStorage.getItem('isomo_motivation_dismissed_'+userId+'_'+today))}catch{setOpen(true)}try{localStorage.setItem(storageKey,JSON.stringify(old))}catch{}try{await api.post('/api/progress',{progress:{...cloud,_motivation:old}})}catch{}};load();return()=>{active=false}},[storageKey,today,userId]);
 const invite=async()=>{const code='ISOMO-'+userId.replace(/[^a-z0-9]/gi,'').slice(-6).toUpperCase();const url=window.location.origin+'/?invite='+encodeURIComponent(code);const text='Join me on ISOMO Academy DET Prep! Let us build our English skills together: '+url;try{if(navigator.share)await navigator.share({title:'Join ISOMO DET Prep',text,url});else await navigator.clipboard.writeText(text);setData(d=>{const n={...d,invites:d.invites+1};try{localStorage.setItem(storageKey,JSON.stringify(n))}catch{}api.get('/api/progress').then((r:any)=>api.post('/api/progress',{progress:{...(r.data.progress||{}),_motivation:n}})).catch(()=>{});return n})}catch(e:any){if(e?.name!=='AbortError')return}};
 if(!ready||!open)return null;
 const power=data.streak+Math.floor(data.invites/3);
 return <div className="motivation-popup-backdrop" role="presentation" onClick={dismiss}>
  <section className="motivation-popup" role="dialog" aria-modal="true" aria-label="Welcome back and learning streak">
   <button className="motivation-popup-close" type="button" aria-label="Close welcome message" onClick={dismiss}><X size={18}/></button>
   <div className="motivation-kicker">✦ YOUR ISOMO JOURNEY ✦</div>
   <h2>Welcome back, {name.trim().split(/\s+/)[0]}! 🌟</h2>
   <p className="motivation-popup-message">Your visit makes a difference. Every time you return, you strengthen a habit that can open new doors. Keep showing up — your future self will thank you!</p>
   <div className="motivation-popup-stats">
    <div className="motivation-stat"><strong><Flame size={20} style={{display:'inline',verticalAlign:'-3px'}}/> {data.streak}</strong><span>day streak</span></div>
    <div className="motivation-stat"><strong>{data.visits}</strong><span>learning visits</span></div>
    <div className="motivation-stat"><strong>{data.best}</strong><span>personal best</span></div>
    <div className="motivation-stat"><strong>{power}</strong><span>streak power</span></div>
   </div>
   <div className="motivation-kicker">YOUR REWARD MILESTONES</div>
   <div className="motivation-rewards">{rewards.map(r=><div key={r.day} className={'motivation-reward '+(data.rewards.includes(r.day)?'earned':'')}><span>{r.icon}</span><strong>{r.day}-day gift</strong><small>{data.rewards.includes(r.day)?'UNLOCKED · '+r.title:r.title}</small></div>)}</div>
   {data.streak>=7&&<div className="motivation-toast">🎉 {data.streak>=14?'Your 14-day gift is unlocked! You are building an excellent habit.':'You earned your first 7-day badge! Come back tomorrow to protect your streak.'}</div>}
   <div className="motivation-invite"><div><strong><Users size={16} style={{display:'inline',verticalAlign:'-3px'}}/> Grow your learning circle</strong><p>Invite friends to learn with you. Every 3 invitations shared adds a bonus point to your streak power.</p></div><button className="btn" type="button" onClick={invite}>Invite a friend <Sparkles size={15}/></button></div>
   <div className="motivation-popup-hint">Tap anywhere to continue learning</div>
  </section>
 </div>;
}

```


---

## FILE: `src/PWAInstall.tsx`

```tsx
import { useEffect, useState } from 'react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export default function PWAInstall() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    setIos(isIOS);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(isStandalone);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setHelpOpen(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) return null;

  const install = async () => {
    if (!installPrompt) {
      setHelpOpen(true);
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    setInstallPrompt(null);
  };

  return (
    <>
      <button
        type="button"
        onClick={install}
        aria-label="Install ISOMO Academy Prep Center"
        style={{
          position: 'fixed', right: 18, bottom: 18, zIndex: 1000,
          border: 0, borderRadius: 999, padding: '12px 17px',
          background: '#0b766e', color: '#fffaf0', fontWeight: 700,
          fontSize: 14, boxShadow: '0 5px 22px rgba(0,0,0,.2)',
          cursor: 'pointer'
        }}
      >
        ↓ Install app
      </button>

      {helpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="isomo-install-title"
          onClick={() => setHelpOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1001, background: 'rgba(0,0,0,.48)',
            display: 'grid', placeItems: 'center', padding: 20
          }}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            style={{
              width: 'min(100%, 420px)', background: '#fffaf0', color: '#173b38',
              borderRadius: 20, padding: 24, boxShadow: '0 18px 60px rgba(0,0,0,.25)'
            }}
          >
            <h2 id="isomo-install-title" style={{ margin: '0 0 10px', fontSize: 21 }}>
              Install ISOMO Prep Center
            </h2>
            {ios ? (
              <>
                <p>On your iPhone or iPad:</p>
                <ol style={{ paddingLeft: 22, lineHeight: 1.7 }}>
                  <li>Open this page in Safari.</li>
                  <li>Tap the Share button.</li>
                  <li>Choose <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong>.</li>
                </ol>
              </>
            ) : (
              <>
                <p>Use your browser menu to install the app on this device.</p>
                <ol style={{ paddingLeft: 22, lineHeight: 1.7 }}>
                  <li>Open the browser menu (⋮ or ⋯).</li>
                  <li>Choose <strong>Install app</strong> or <strong>Add to Home Screen</strong>.</li>
                  <li>Confirm the installation.</li>
                </ol>
              </>
            )}
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              style={{
                marginTop: 8, border: 0, borderRadius: 10, padding: '11px 16px',
                background: '#0b766e', color: 'white', fontWeight: 700, cursor: 'pointer'
              }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

```


---

## FILE: `src/ProjectsHub.css`

```css
.projects-page{max-width:1180px;margin:0 auto;padding-bottom:50px;color:var(--ink,#294552)}.projects-hero{display:flex;align-items:center;justify-content:space-between;gap:22px;padding:30px 32px;border-radius:20px;background:linear-gradient(125deg,#173b38,#286654);color:#fff;box-shadow:0 14px 34px #183e3020}.projects-kicker{display:block;font-size:9px;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:#729781}.projects-hero .projects-kicker{color:#c2e5d1}.projects-hero h1{font-size:clamp(26px,4vw,39px);letter-spacing:-.04em;margin:9px 0}.projects-hero p{font-size:13px;line-height:1.7;color:#d8e9df;max-width:690px;margin:0}.projects-hero-mark{display:grid;justify-items:center;gap:9px;padding:18px;border:1px solid #ffffff30;border-radius:16px;background:#ffffff12;min-width:130px}.projects-hero-mark span{font-size:8px;letter-spacing:.13em;font-weight:900;color:#d4e7dc}.projects-notice{display:flex;justify-content:space-between;align-items:center;margin:13px 0;padding:10px 13px;border:1px solid #d4e7dc;border-radius:10px;background:#f1f8f3;color:#2d674d;font-size:12px}.projects-notice button,.project-close{border:0;background:transparent;color:inherit;cursor:pointer}.projects-toolbar{display:flex;justify-content:space-between;align-items:end;margin:26px 0 13px}.projects-toolbar h2{font-size:22px;margin:5px 0}.project-create-button,.project-create-footer button,.projects-empty button{display:flex;align-items:center;gap:7px;border:0;border-radius:10px;padding:11px 15px;background:#23634d;color:#fff;font-size:12px;font-weight:800;cursor:pointer}.projects-filter-row{display:flex;flex-direction:column;gap:12px;margin-bottom:18px}.projects-search{display:flex;align-items:center;gap:9px;padding:10px 12px;border:1px solid var(--line,#e1e9e5);border-radius:10px;background:var(--surface,#fff);max-width:420px}.projects-search input{border:0;outline:0;background:transparent;color:inherit;width:100%;font:inherit;font-size:12px}.projects-filter-chips{display:flex;gap:7px;overflow-x:auto;padding-bottom:5px}.projects-filter-chips button{white-space:nowrap;border:1px solid var(--line,#e1e9e5);border-radius:30px;padding:7px 11px;background:var(--surface,#fff);color:var(--muted,#71837e);font-size:10px;cursor:pointer}.projects-filter-chips button.active{background:#e5f1e9;border-color:#b8d5c3;color:#245d48;font-weight:800}.projects-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px}.project-card{display:flex;flex-direction:column;align-items:stretch;text-align:left;min-height:220px;padding:17px;border:1px solid var(--line,#e1e9e5);border-radius:15px;background:var(--surface,#fff);color:inherit;cursor:pointer;transition:transform .18s,border-color .18s,box-shadow .18s}.project-card:hover{transform:translateY(-2px);border-color:#a9c9b5;box-shadow:0 10px 25px #193b2b0d}.project-card-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}.project-category-icon{font-size:24px}.project-status{padding:5px 8px;border-radius:20px;font-size:9px;font-weight:800;background:#f0f3f1;color:#63756e}.status-active{background:#e6f3e9;color:#28744e}.status-review{background:#fff3dc;color:#916523}.status-completed{background:#e9edf9;color:#5265a3}.project-card h3{font-size:15px;margin:7px 0}.project-card>p{font-size:11px;line-height:1.6;color:var(--muted,#778984);margin:0 0 18px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.project-card-bottom{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:auto;padding-top:12px;border-top:1px solid var(--line,#edf0ee);font-size:9px;color:var(--muted,#71837e)}.project-card-bottom span{display:flex;align-items:center;gap:4px}.project-create-panel,.project-panel{padding:18px;border:1px solid var(--line,#e1e9e5);border-radius:15px;background:var(--surface,#fff)}.project-create-panel{margin-bottom:18px}.project-panel-title{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}.project-panel-title h3{font-size:15px;margin:5px 0 0}.project-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.project-form-grid label{display:grid;gap:6px;font-size:10px;font-weight:800;color:var(--muted,#74857f)}.project-form-grid input,.project-form-grid select,.project-form-grid textarea,.project-add-task input,.project-add-task textarea,.project-task-controls select,.project-task-controls input,.project-invite input,.project-update-compose textarea{width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--line,#dfe8e3);border-radius:9px;background:var(--surface,#fff);color:var(--ink,#294552);font:inherit;font-size:12px}.project-description-field{grid-column:1/-1}.project-create-footer{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:14px}.project-create-footer span{font-size:10px;color:var(--muted,#778984)}.project-create-footer button:disabled{opacity:.5;cursor:not-allowed}.project-empty,.project-loading{padding:45px 18px;text-align:center;border:1px dashed var(--line,#dbe5df);border-radius:15px;color:var(--muted,#74857f)}.projects-empty>div{margin:auto;width:55px;height:55px;display:grid;place-items:center;border-radius:16px;background:#eaf3ec;color:#2a684f}.projects-empty h3{color:var(--ink,#294552);margin:13px 0 6px}.projects-empty p{max-width:570px;margin:0 auto 17px;font-size:12px;line-height:1.7}.projects-empty button{margin:auto}.projects-guidance{display:flex;align-items:flex-start;gap:10px;margin-top:20px;padding:13px 15px;border-radius:12px;background:#f0f6f1;color:#466a58;font-size:11px;line-height:1.7}.projects-guidance svg{flex-shrink:0;margin-top:2px}.project-back{display:flex;align-items:center;gap:6px;border:0;background:transparent;color:var(--muted,#73847e);font-size:11px;padding:12px 0;cursor:pointer}.project-detail-head{display:flex;justify-content:space-between;gap:15px;align-items:start;margin:5px 0 18px}.project-detail-head h2{font-size:25px;margin:7px 0}.project-detail-head p{font-size:12px;line-height:1.7;color:var(--muted,#74857f);max-width:700px}.project-detail-head select{padding:9px;border:1px solid var(--line,#dfe8e3);border-radius:9px;background:var(--surface,#fff);color:inherit;font-size:11px}.project-workspace-grid{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(280px,.8fr);gap:14px}.project-tasks{min-height:430px}.project-count{display:flex;align-items:center;gap:5px;font-size:10px;color:var(--muted,#71837e)}.project-add-task{display:grid;gap:8px;padding:12px;border-radius:11px;background:#f6f8f6}.project-task-controls{display:flex;gap:7px}.project-task-controls select,.project-task-controls input{flex:1;min-width:0}.project-task-controls button,.project-invite button,.project-update-compose button{display:flex;align-items:center;justify-content:center;gap:5px;border:0;border-radius:8px;padding:9px 11px;background:#28674f;color:#fff;font-size:10px;font-weight:800;cursor:pointer}.project-task-list{display:grid;gap:7px;margin-top:13px}.project-task{display:flex;align-items:center;gap:10px;padding:11px;border:1px solid var(--line,#e7ece9);border-radius:10px}.project-task.done{background:#f6faf7}.project-task-check{border:0;background:transparent;color:#7e9c8c;cursor:pointer}.project-task-check svg{width:18px;height:18px}.doing-icon{color:#d49a42}.project-task-main{flex:1;min-width:0}.project-task-main strong{font-size:11px}.project-task-main p{font-size:10px;color:var(--muted,#778984);margin:4px 0}.project-task-main small{font-size:8px;letter-spacing:.06em;color:#899892}.project-task.done .project-task-main strong{text-decoration:line-through;color:#83918b}.project-task>select{max-width:90px;padding:6px;border:1px solid var(--line,#e2e9e5);border-radius:7px;background:var(--surface,#fff);font-size:9px;color:inherit}.project-side-column{display:grid;align-content:start;gap:13px}.project-member-list{display:grid;gap:10px}.project-member{display:flex;align-items:center;gap:9px}.project-avatar{width:29px;height:29px;border-radius:50%;display:grid;place-items:center;background:#e8f1eb;color:#28644d;font-size:10px;font-weight:900}.project-member strong,.project-member small{display:block}.project-member strong{font-size:10px}.project-member small{font-size:9px;color:var(--muted,#7b8c85);margin-top:2px}.project-invite{margin-top:14px;padding-top:12px;border-top:1px solid var(--line,#e6ece8)}.project-invite label{display:block;font-size:9px;font-weight:800;color:var(--muted,#71837e);margin-bottom:6px}.project-invite>div{display:flex;gap:6px}.project-invite small{display:block;margin-top:6px;font-size:9px;color:var(--muted,#7b8c85)}.project-update-compose{display:grid;gap:7px}.project-update-compose button{justify-self:end}.project-update-list{display:grid;gap:9px;margin-top:12px;max-height:260px;overflow:auto}.project-update-list article{padding:10px;border-radius:9px;background:#f6f8f6}.project-update-list p{font-size:11px;line-height:1.6;margin:0 0 6px;white-space:pre-wrap}.project-update-list small,.project-muted{font-size:9px;color:var(--muted,#7b8c85)}.project-empty-small{text-align:center;padding:20px;color:var(--muted,#7b8c85);font-size:11px}.project-empty-small svg{opacity:.5}.project-empty-small p{margin:7px 0}@media(max-width:900px){.projects-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.project-workspace-grid{grid-template-columns:1fr}}@media(max-width:600px){.projects-hero{padding:23px 19px}.projects-hero-mark{display:none}.projects-toolbar{align-items:center}.projects-toolbar h2{font-size:19px}.project-create-button{padding:9px 10px;font-size:10px}.projects-grid{grid-template-columns:1fr}.project-form-grid{grid-template-columns:1fr}.project-description-field{grid-column:auto}.project-create-footer,.project-detail-head{align-items:stretch;flex-direction:column}.project-create-footer button{justify-content:center}.project-task-controls{flex-wrap:wrap}.project-task-controls button{flex:1}.project-task>select{max-width:82px}.project-card{min-height:180px}}
```


---

## FILE: `src/ProjectsHub.tsx`

```tsx
import { useEffect, useMemo, useState } from 'react';
import { api } from './lib';
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, Circle, ClipboardList, FolderKanban, Plus, Users, X, MessageSquare, UserPlus, BookOpen, Search, FlaskConical } from 'lucide-react';
import './ProjectsHub.css';

type Project = {id:string;title:string;description:string;category:string;subcategory:string;project_type:'individual'|'group';owner_id:string;status:string;members:any[];task_count:number;done_count:number;viewer_role:string};
type Task = {id:string;title:string;description:string;status:'todo'|'doing'|'done';priority:string;assignee_id:string|null;due_date:string|null};
const categoryIcons:Record<string,string>={Science:'🧪',Psychology:'🧠',Community:'🌍',Economics:'📈',DIY:'🛠️',Technology:'💻',Environment:'🌱',Business:'💡','Arts & Design':'🎨',Health:'❤️',Agriculture:'🌾',Humanities:'📚'};
const statusLabels:Record<string,string>={planning:'Planning',active:'In progress',review:'Workshop review',completed:'Completed'};
export default function ProjectsHub({user}:{user:any}){
 const [projects,setProjects]=useState<Project[]>([]);const [categories,setCategories]=useState<string[]>([]);const [subcategories,setSubcategories]=useState<Record<string,string[]>>({});
 const [selected,setSelected]=useState<any>(null);const [tasks,setTasks]=useState<Task[]>([]);const [members,setMembers]=useState<any[]>([]);const [updates,setUpdates]=useState<any[]>([]);
 const [filter,setFilter]=useState('All');const [search,setSearch]=useState('');const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');
 const [creating,setCreating]=useState(false);const [title,setTitle]=useState('');const [description,setDescription]=useState('');const [category,setCategory]=useState('Science');const [subcategory,setSubcategory]=useState('Biology');const [projectType,setProjectType]=useState<'individual'|'group'>('individual');
 const [inviteEmail,setInviteEmail]=useState('');const [taskTitle,setTaskTitle]=useState('');const [taskDescription,setTaskDescription]=useState('');const [taskPriority,setTaskPriority]=useState('medium');const [taskDue,setTaskDue]=useState('');const [updateText,setUpdateText]=useState('');
 const load=async()=>{setLoading(true);try{const r=await api.get('/api/projects');setProjects(r.data.projects||[]);setCategories(r.data.categories||[]);setSubcategories(r.data.subcategories||{});}catch(e:any){setNotice(e.message||'Projects could not be loaded.');}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const openProject=async(p:Project)=>{setBusy(true);try{const r=await api.get('/api/projects/'+p.id);setSelected(r.data.project);setTasks(r.data.tasks||[]);setMembers(r.data.members||[]);setUpdates(r.data.updates||[]);}catch(e:any){setNotice(e.message||'This project could not be opened.');}finally{setBusy(false);}};
 const filtered=useMemo(()=>projects.filter(p=>(filter==='All'||p.category===filter)&&((p.title+' '+p.description+' '+p.subcategory).toLowerCase().includes(search.toLowerCase()))),[projects,filter,search]);
 const createProject=async()=>{if(!title.trim())return;setBusy(true);try{const r=await api.post('/api/projects',{title,description,category,subcategory,project_type:projectType});setProjects(v=>[r.data.project,...v]);setCreating(false);setTitle('');setDescription('');setNotice('Your project workspace is ready.');await openProject(r.data.project);}catch(e:any){setNotice(e.message||'Project could not be created.');}finally{setBusy(false);}};
 const invite=async()=>{if(!inviteEmail.trim()||!selected)return;setBusy(true);try{await api.post('/api/projects/'+selected.id+'/members',{email:inviteEmail});setInviteEmail('');const r=await api.get('/api/projects/'+selected.id);setMembers(r.data.members||[]);setNotice('Student added to this private group.');}catch(e:any){setNotice(e.message||'Could not add this student.');}finally{setBusy(false);}};
 const addTask=async()=>{if(!taskTitle.trim()||!selected)return;setBusy(true);try{await api.post('/api/projects/'+selected.id+'/tasks',{title:taskTitle,description:taskDescription,priority:taskPriority,due_date:taskDue||null});setTaskTitle('');setTaskDescription('');setTaskDue('');const r=await api.get('/api/projects/'+selected.id);setTasks(r.data.tasks||[]);setNotice('Workshop task added.');}catch(e:any){setNotice(e.message||'Task could not be added.');}finally{setBusy(false);}};
 const updateTask=async(t:Task,status:Task['status'])=>{try{await api.post('/api/projects/tasks/'+t.id,{status});setTasks(v=>v.map(x=>x.id===t.id?{...x,status}:x));}catch(e:any){setNotice(e.message||'Task status could not be changed.');}};
 const postUpdate=async()=>{if(!updateText.trim()||!selected)return;setBusy(true);try{await api.post('/api/projects/'+selected.id+'/updates',{body:updateText});setUpdateText('');const r=await api.get('/api/projects/'+selected.id);setUpdates(r.data.updates||[]);}catch(e:any){setNotice(e.message||'Update could not be posted.');}finally{setBusy(false);}};
 const changeStatus=async(status:string)=>{try{await api.post('/api/projects/'+selected.id+'/status',{status});setSelected((p:any)=>({...p,status}));setProjects(v=>v.map(p=>p.id===selected.id?{...p,status}:p));}catch(e:any){setNotice(e.message||'Status could not be changed.');}};
 const teacher=String(user?.role||'').toLowerCase()==='teacher'||String(user?.role||'').toLowerCase()==='admin';
 return <div className="page projects-page">
  <div className="projects-hero"><div><span className="projects-kicker">ISOMO PROJECT LAB · LEARN BY MAKING</span><h1>Ideas become real things.</h1><p>Plan an investigation, build a prototype, solve a community problem or run a workshop with other learners. Every project has a clear workspace for tasks, notes and progress.</p></div><div className="projects-hero-mark"><FolderKanban size={34}/><span>PLAN · BUILD · SHARE</span></div></div>
  {notice&&<div className="projects-notice" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss"><X size={14}/></button></div>}
  {selected? <div className="project-detail">
   <button className="project-back" onClick={()=>setSelected(null)}><ArrowLeft size={16}/> All projects</button>
   <div className="project-detail-head"><div><span className="projects-kicker">{categoryIcons[selected.category]||'📘'} {selected.category} / {selected.subcategory} · {selected.project_type==='group'?'PRIVATE GROUP WORKSPACE':'INDIVIDUAL PROJECT'}</span><h2>{selected.title}</h2><p>{selected.description||'A space to explore the question, plan the work and document what you discover.'}</p></div><select aria-label="Project status" value={selected.status} disabled={!['owner','teacher'].includes(selected.viewer_role)} onChange={e=>changeStatus(e.target.value)}>{Object.entries(statusLabels).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></div>
   <div className="project-workspace-grid">
    <section className="project-panel project-tasks"><div className="project-panel-title"><div><span className="projects-kicker">WORKSHOP BOARD</span><h3>Tasks and milestones</h3></div><span className="project-count">{tasks.filter(t=>t.status==='done').length}/{tasks.length} done</span></div>
     <div className="project-add-task"><input value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="Add a task or workshop activity…" maxLength={180}/><textarea value={taskDescription} onChange={e=>setTaskDescription(e.target.value)} placeholder="What needs to be done? (optional)" rows={2}/><div className="project-task-controls"><select value={taskPriority} onChange={e=>setTaskPriority(e.target.value)}><option value="low">Low priority</option><option value="medium">Medium priority</option><option value="high">High priority</option></select><input type="date" value={taskDue} onChange={e=>setTaskDue(e.target.value)}/><button disabled={busy||!taskTitle.trim()} onClick={addTask}><Plus size={15}/> Add task</button></div></div>
     <div className="project-task-list">{tasks.length?tasks.map(t=><article className={'project-task '+t.status} key={t.id}><button className="project-task-check" onClick={()=>updateTask(t,t.status==='done'?'todo':t.status==='todo'?'doing':'done')} title="Move task to next stage">{t.status==='done'?<CheckCircle2/>:t.status==='doing'?<Circle className="doing-icon"/>:<Circle/>}</button><div className="project-task-main"><strong>{t.title}</strong>{t.description&&<p>{t.description}</p>}<small>{t.priority.toUpperCase()} PRIORITY {t.due_date?' · DUE '+new Date(t.due_date+'T00:00:00').toLocaleDateString():''}</small></div><select value={t.status} onChange={e=>updateTask(t,e.target.value as Task['status'])}><option value="todo">To do</option><option value="doing">Doing</option><option value="done">Done</option></select></article>):<div className="project-empty-small"><ClipboardList size={24}/><p>No tasks yet. Add the first step of your workshop.</p></div>}</div>
    </section>
    <aside className="project-side-column">
     <section className="project-panel"><div className="project-panel-title"><div><span className="projects-kicker">PROJECT TEAM</span><h3>Members</h3></div><span className="project-count"><Users size={14}/> {members.length}</span></div><div className="project-member-list">{members.map((m:any)=><div className="project-member" key={m.user_id}><span className="project-avatar">{m.role==='teacher'?'T':m.role==='owner'?'★':'S'}</span><div><strong>{m.role==='teacher'?'Teacher':m.role==='owner'?'Project owner':'Student member'}</strong><small>{m.role==='teacher'?'Teacher access':m.role==='owner'?'Workspace creator':'Group participant'}</small></div></div>)}</div>
      {selected.project_type==='group'&&selected.viewer_role==='owner'&&<div className="project-invite"><label>Add a student by approved ISOMO email</label><div><input type="email" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} placeholder="student@example.com"/><button onClick={invite} disabled={busy||!inviteEmail.trim()}><UserPlus size={15}/></button></div><small>Only the invited student and enrolled teachers can see this group.</small></div>}
     </section>
     <section className="project-panel"><div className="project-panel-title"><div><span className="projects-kicker">WORKSHOP JOURNAL</span><h3>Updates and reflections</h3></div><MessageSquare size={18}/></div><div className="project-update-compose"><textarea value={updateText} onChange={e=>setUpdateText(e.target.value)} rows={3} placeholder="Share progress, an observation, a question or a reflection…"/><button onClick={postUpdate} disabled={busy||!updateText.trim()}>Post update <ArrowRight size={14}/></button></div><div className="project-update-list">{updates.map((u:any)=><article key={u.id}><p>{u.body}</p><small>{u.user_id===user.userId?'You':members.find((m:any)=>m.user_id===u.user_id)?.role==='teacher'?'Teacher':'Group member'} · {new Date(u.created_at).toLocaleString()}</small></article>)}{!updates.length&&<p className="project-muted">Your project journal will appear here.</p>}</div></section>
    </aside>
   </div>
  </div>:<>
   <div className="projects-toolbar"><div><span className="projects-kicker">YOUR WORKSPACES</span><h2>Projects and workshops</h2></div><button className="project-create-button" onClick={()=>setCreating(v=>!v)}><Plus size={17}/> Start a project</button></div>
   <div className="projects-filter-row"><div className="projects-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a project or topic…"/></div><div className="projects-filter-chips"><button className={filter==='All'?'active':''} onClick={()=>setFilter('All')}>All</button>{categories.map(c=><button key={c} className={filter===c?'active':''} onClick={()=>setFilter(c)}>{categoryIcons[c]} {c}</button>)}</div></div>
   {creating&&<section className="project-create-panel"><div className="project-panel-title"><div><span className="projects-kicker">NEW WORKSPACE</span><h3>What would you like to explore?</h3></div><button className="project-close" onClick={()=>setCreating(false)}><X size={18}/></button></div><div className="project-form-grid"><label>Project title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Build a low-cost water filter"/></label><label>Category<select value={category} onChange={e=>{setCategory(e.target.value);setSubcategory((subcategories[e.target.value]||[])[0]||'');}}>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>Subject / section<select value={subcategory} onChange={e=>setSubcategory(e.target.value)}>{(subcategories[category]||[]).map(s=><option key={s}>{s}</option>)}</select></label><label>Project format<select value={projectType} onChange={e=>setProjectType(e.target.value as any)}><option value="individual">Individual project</option><option value="group">Group project (private team)</option></select></label><label className="project-description-field">Purpose and plan<textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="What question will you investigate? What do you hope to make, test or change?"/></label></div><div className="project-create-footer"><span>{projectType==='group'?'Teachers are automatically enrolled in every student group.':'Only you can see this individual workspace.'}</span><button disabled={busy||title.trim().length<3} onClick={createProject}>{busy?'Creating…':'Create workspace'} <ArrowRight size={15}/></button></div></section>}
   {loading?<div className="project-loading">Loading your project spaces…</div>:filtered.length?<div className="projects-grid">{filtered.map(p=><button className="project-card" key={p.id} onClick={()=>openProject(p)}><div className="project-card-top"><span className="project-category-icon">{categoryIcons[p.category]||'📘'}</span><span className={'project-status status-'+p.status}>{statusLabels[p.status]||p.status}</span></div><span className="projects-kicker">{p.category} · {p.subcategory}</span><h3>{p.title}</h3><p>{p.description||'A new learning project. Open the workspace to plan your next steps.'}</p><div className="project-card-bottom"><span>{p.project_type==='group'?<><Users size={14}/> Private group</>:<>👤 Individual</>} · {p.members?.length||1} members</span><span>{p.done_count||0}/{p.task_count||0} tasks <ArrowRight size={14}/></span></div></button>)}</div>:<div className="projects-empty"><div><FlaskConical size={30}/></div><h3>Your next idea starts here.</h3><p>Create an individual investigation or open a private group workshop. You can work on science experiments, community initiatives, economics, psychology, engineering, creative builds and much more.</p><button onClick={()=>setCreating(true)}><Plus size={16}/> Create your first project</button></div>}
  </>}
  <div className="projects-guidance"><BookOpen size={17}/><span><strong>Workshop method:</strong> define a question, research what is already known, plan the method, divide responsibilities, document evidence, test or build, reflect on limitations and present what you learned.</span></div>
 </div>;
}

```


---

## FILE: `src/SATCenter.tsx`

```tsx
import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Calculator, GraduationCap, Library, Save, Sparkles } from 'lucide-react';
import SATQuest from './SATQuest';
import SATVocabTrainer from './SATVocabTrainer';
import SATMaths from './SATMaths';

type SATPreviousScores = { readingWriting: number | ''; math: number | '' };

export default function SATCenter({userId,onBack,scores,onSaveScores}:{userId:string;onBack:()=>void;scores:SATPreviousScores;onSaveScores:(scores:SATPreviousScores)=>Promise<void>}) {
  const [section,setSection]=useState<'home'|'quest'|'vocabulary'|'maths'>('home');
  const [draft,setDraft]=useState<SATPreviousScores>(scores || {readingWriting:'',math:''});
  useEffect(()=>{setDraft(scores || {readingWriting:'',math:''});},[scores.readingWriting,scores.math]);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState('');
  const update=(key:keyof SATPreviousScores,raw:string)=>{
    if(raw!=='' && (!Number.isFinite(Number(raw)) || Number(raw)>800)) {
      setMessage('SAT section scores cannot exceed 800.');
      return;
    }
    setDraft(current=>({...current,[key]:raw===''?'':Number(raw)}));
    setMessage('');
  };
  const valid=(value:number|'')=>value!=='' && Number(value)>=200 && Number(value)<=800;
  const overall=valid(draft.readingWriting)&&valid(draft.math)?Number(draft.readingWriting)+Number(draft.math):null;
  const save=async()=>{
    const entered=[draft.readingWriting,draft.math].filter(value=>value!=='');
    if(!entered.length){setMessage('Enter at least one previous SAT section score.');return;}
    if(entered.some(value=>!valid(value))){setMessage('Each entered SAT section score must be between 200 and 800.');return;}
    setSaving(true);setMessage('');
    try{await onSaveScores(draft);setMessage('Your previous SAT scores have been saved.');}
    catch{setMessage('Your scores could not sync. Please try again.');}
    finally{setSaving(false);}
  };
  if(section==='quest') return <SATQuest userId={userId} onBack={()=>setSection('home')}/>;
  if(section==='vocabulary') return <SATVocabTrainer userId={userId} onBack={()=>setSection('home')}/>;
  if(section==='maths') return <SATMaths onBack={()=>setSection('home')}/>;
  return <main className="page sat-center-page">
    <div className="sat-center-heading">
      <button className="btn outline" onClick={onBack}><ArrowLeft size={16}/> Back</button>
      <div className="sat-center-kicker"><GraduationCap size={17}/> ISOMO ACADEMY · SAT WORLD</div>
      <h1>Welcome to SAT World.</h1>
      <p>Build confidence through focused practice, clear explanations and academic vocabulary.</p>
    </div>
    <section className="sat-previous-score-panel">
      <div className="sat-previous-score-copy"><div className="sat-center-kicker">YOUR STARTING POINT</div><h2>Enter your previous SAT scores</h2><p>Choose any section scores you already have. Each section accepts 200–800. You can leave a field blank and update it later.</p></div>
      <div className="sat-previous-fields">
        <label><span>Reading & Writing</span><input type="number" min="200" max="800" step="1" inputMode="numeric" placeholder="200–800" value={draft.readingWriting} onChange={e=>update('readingWriting',e.target.value)} onBlur={()=>{if(draft.readingWriting!==''&&!valid(draft.readingWriting))setMessage('Reading & Writing must be between 200 and 800.')}}/></label>
        <label><span>Math</span><input type="number" min="200" max="800" step="1" inputMode="numeric" placeholder="200–800" value={draft.math} onChange={e=>update('math',e.target.value)} onBlur={()=>{if(draft.math!==''&&!valid(draft.math))setMessage('Math must be between 200 and 800.')}}/></label>
      </div>
      <div className="sat-previous-total"><span>Automatic overall SAT score</span><strong>{overall??'—'}<small> / 1600</small></strong><p>{overall!==null?'Reading & Writing + Math':'Enter both section scores to calculate your total.'}</p></div>
      <div className="sat-previous-save"><button className="btn primary" onClick={save} disabled={saving}><Save size={15}/>{saving?'Saving…':'Save previous scores'}</button>{message&&<span role="status">{message}</span>}</div>
    </section>
    <div className="sat-center-grid">
      <button className="sat-center-card sat-card-blue" onClick={()=>setSection('quest')}>
        <span className="sat-card-icon"><Calculator size={27}/></span><span className="sat-card-label">PRACTICE & DIAGNOSTICS</span>
        <strong>SAT Quest</strong><span>Practise Reading & Writing and Math with timed questions, explanations and a performance review.</span><em>Start SAT practice <span>→</span></em>
      </button>
      <button className="sat-center-card sat-card-violet" onClick={()=>setSection('vocabulary')}>
        <span className="sat-card-icon"><Library size={27}/></span><span className="sat-card-label">ACADEMIC WORD POWER</span>
        <strong>Vocabulary Rush</strong><span>Explore the full 611-word library, study definitions and train with timed vocabulary rounds.</span><em>Play Vocabulary Rush <span>→</span></em>
      </button>
      <button className="sat-center-card sat-card-blue" onClick={()=>setSection('maths')}>
        <span className="sat-card-icon"><Calculator size={27}/></span><span className="sat-card-label">LESSONS · QUIZZES · PRACTICE PAPERS</span>
        <strong>SAT Maths</strong><span>Study all four SAT Maths domains through guided lessons, worked examples, short videos, skill quizzes and official practice PDFs.</span><em>Explore SAT Maths <span>→</span></em>
      </button>
    </div>
    <div className="sat-center-note"><Sparkles size={18}/><p><strong>Make every session count.</strong> Review explanations after each practice set and revisit unfamiliar words before moving to the next challenge.</p></div>
  </main>;
}

```


---

## FILE: `src/SATMaths.css`

```css
.sat-maths-page{max-width:1100px;margin:0 auto;padding-bottom:60px;color:#203849}.sat-maths-top{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}.sat-maths-kicker,.sat-maths-eyebrow{display:flex;align-items:center;gap:7px;color:#647f9b;font-size:10px;font-weight:900;letter-spacing:1.3px}.sat-maths-calculator{display:inline-grid;place-items:center;width:25px;height:25px;border-radius:8px;background:#e8edf9;color:#4c64a0;font-size:17px}.sat-maths-hero{display:flex;justify-content:space-between;align-items:center;gap:25px;margin:22px 0 25px;padding:clamp(24px,4vw,42px);border-radius:23px;background:radial-gradient(circle at 85% 10%,#657fd1,transparent 34%),linear-gradient(130deg,#1b345e,#28265a);color:#fff}.sat-maths-hero h1{margin:10px 0;font:850 clamp(30px,4vw,43px) Manrope,sans-serif}.sat-maths-hero p{max-width:610px;color:#e0e7fa;font-size:13px;line-height:1.7}.sat-maths-hero-icon{display:grid;place-items:center;flex:none;width:110px;height:110px;border:1px solid #ffffff38;border-radius:25px;background:#ffffff12;color:#fff;font:700 60px Georgia}.sat-maths-stats{display:flex;gap:20px;flex-wrap:wrap;margin-top:19px;color:#dce5fa;font-size:10px}.sat-maths-stats strong{font-size:18px;color:white;margin-right:5px}.sat-maths-domain{margin:26px 0}.sat-maths-domain-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.sat-maths-domain-heading h2{margin:0;font:850 20px Manrope,sans-serif}.sat-maths-domain-heading span{color:#7d8c99;font-size:11px}.sat-maths-skill-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.sat-maths-skill{display:flex;flex-direction:column;align-items:flex-start;gap:11px;min-height:150px;padding:19px;border:1px solid #e3e9ef;border-radius:15px;background:#fff;color:#203849;text-align:left;cursor:pointer;box-shadow:0 5px 18px #18374708;transition:.2s}.sat-maths-skill:hover{transform:translateY(-2px);border-color:#c5d0e8;box-shadow:0 12px 26px #18374712}.sat-maths-skill-top{display:flex;align-items:center;gap:7px;color:#6375aa;font-size:10px;font-weight:800}.sat-maths-skill strong{font:800 15px Manrope,sans-serif}.sat-maths-skill small{color:#7c8995;font-size:11px}.sat-maths-skill em{display:flex;align-items:center;gap:8px;margin-top:auto;color:#4864a4;font-size:11px;font-weight:850;font-style:normal}.sat-maths-skill em span{font-size:18px}.sat-maths-resource{margin:38px 0 10px;padding:clamp(18px,3vw,28px);border:1px solid #e2e8ed;border-radius:19px;background:#f8fafc}.sat-maths-resource-heading{display:flex;justify-content:space-between;gap:20px;color:#4d639e}.sat-maths-resource-heading h2{margin:7px 0;color:#203849;font:850 24px Manrope,sans-serif}.sat-maths-resource-heading p{max-width:700px;color:#73828d;font-size:12px;line-height:1.7}.sat-maths-paper-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;margin-top:18px}.sat-maths-paper{padding:15px;border:1px solid #e4e9ef;border-radius:13px;background:#fff}.sat-maths-paper>strong,.sat-maths-paper>small{display:block}.sat-maths-paper>strong{font-size:13px;color:#2a4052}.sat-maths-paper>small{margin:5px 0 12px;color:#8a969e;font-size:10px}.sat-maths-paper>div{display:flex;gap:8px;flex-wrap:wrap}.sat-maths-paper button,.sat-maths-paper>div>a{display:inline-flex;align-items:center;gap:5px;padding:8px 10px;border:1px solid #dfe5ed;border-radius:8px;background:#f8fafc;color:#455d92;font-size:10px;font-weight:800;text-decoration:none;cursor:pointer}.sat-maths-paper .sat-maths-paper-links{margin-top:9px}.sat-maths-paper-links a{border:0!important;background:transparent!important;padding:3px 0!important;color:#718092!important;text-decoration:underline!important}.sat-maths-note{margin:15px 0;color:#7b8790;font-size:10px;line-height:1.6}.sat-maths-external{display:flex;gap:14px;flex-wrap:wrap}.sat-maths-external a{display:inline-flex;align-items:center;gap:5px;color:#4c659d;font-size:10px;font-weight:800;text-decoration:none}.sat-maths-lesson{max-width:850px;margin:20px auto}.sat-maths-lesson-heading{margin:20px 0}.sat-maths-lesson-heading h1{margin:8px 0;color:#203849;font:850 clamp(25px,4vw,35px) Manrope,sans-serif}.sat-maths-lesson-heading p{color:#7b8992;font-size:12px}.sat-maths-lesson-card,.sat-maths-quiz{margin:14px 0;padding:clamp(18px,3vw,27px);border:1px solid #e3e9ef;border-radius:17px;background:#fff;box-shadow:0 6px 22px #18374708}.sat-maths-lesson-card h2,.sat-maths-quiz h2{display:flex;align-items:center;gap:9px;margin:0 0 17px;color:#2d4662;font:850 18px Manrope,sans-serif}.sat-maths-lesson-card>p,.sat-maths-example p,.sat-maths-quiz>p{color:#586c7a;font-size:13px;line-height:1.8}.sat-maths-example{margin:18px 0;padding:17px;border-radius:12px;background:#f1f5fb}.sat-maths-example strong{color:#435d94;font-size:12px}.sat-maths-video{display:flex;justify-content:space-between;align-items:center;gap:15px;flex-wrap:wrap;padding:14px 0;border-top:1px solid #e9edf1;border-bottom:1px solid #e9edf1}.sat-maths-video>div,.sat-maths-video>div span{display:flex;align-items:center;gap:9px}.sat-maths-video>div{color:#536ca6}.sat-maths-video>div span{align-items:flex-start;flex-direction:column;gap:3px}.sat-maths-video strong{color:#344b60;font-size:12px}.sat-maths-video small{color:#87929b;font-size:10px}.sat-maths-video>a,.sat-maths-modal-head a{display:inline-flex;align-items:center;gap:6px;color:#526ba8;font-size:11px;font-weight:850;text-decoration:none}.sat-maths-complete,.sat-maths-submit{display:inline-flex;align-items:center;gap:7px;margin-top:17px;padding:11px 15px;border:0;border-radius:10px;background:#285c4e;color:white;font-size:11px;font-weight:850;cursor:pointer}.sat-maths-quiz.locked{background:#f5f7f9;opacity:.83}.sat-maths-quiz.locked>p{color:#84919a;font-size:12px}.sat-maths-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.sat-maths-options button{padding:12px;border:1px solid #e1e7ee;border-radius:10px;background:#fff;color:#405568;text-align:left;font-size:12px;cursor:pointer}.sat-maths-options button.selected{border-color:#7186c2;background:#f0f3fc;color:#354f92}.sat-maths-submit{background:#4b619c}.sat-maths-submit:disabled{opacity:.4;cursor:not-allowed}.sat-maths-feedback{margin-top:15px;padding:14px;border-radius:11px}.sat-maths-feedback.correct{background:#edf7f1;color:#28654a}.sat-maths-feedback.incorrect{background:#fff5eb;color:#8a6033}.sat-maths-feedback strong{font-size:12px}.sat-maths-feedback p{margin:6px 0 0;font-size:11px;line-height:1.6}.sat-maths-modal{position:fixed;z-index:1000;inset:4vh 4vw;background:#fff;border:1px solid #dfe5ea;border-radius:14px;box-shadow:0 20px 70px #10243b66;display:flex;flex-direction:column;overflow:hidden}.sat-maths-modal-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid #e6ebef;color:#263f55;font-size:13px}.sat-maths-modal-head>div{display:flex;align-items:center;gap:15px}.sat-maths-modal-head button{border:0;background:transparent;color:#63717c;font-size:18px;cursor:pointer}.sat-maths-modal iframe{width:100%;flex:1;border:0;background:#f1f3f5}@media(max-width:650px){.sat-maths-hero-icon{width:72px;height:72px;font-size:42px}.sat-maths-skill-grid,.sat-maths-paper-grid{grid-template-columns:1fr}.sat-maths-options{grid-template-columns:1fr}.sat-maths-hero{align-items:flex-start}.sat-maths-hero-icon{margin-top:15px}.sat-maths-modal{inset:2vh 2vw}.sat-maths-modal-head{align-items:flex-start;flex-direction:column}.sat-maths-modal-head>div{width:100%;justify-content:space-between}}
.sat-focus-music{margin:20px 0;padding:17px 19px;border:1px solid #dfe7ef;border-radius:17px;background:linear-gradient(135deg,#f7f9fd,#f2f7f6)}
.sat-focus-head{display:flex;align-items:center;gap:12px}
.sat-focus-icon{display:grid;place-items:center;width:42px;height:42px;flex:none;border-radius:13px;background:#e3e9f6;color:#4c649d;font-size:24px}
.sat-focus-head h2{margin:4px 0;color:#203849;font:850 19px Manrope,sans-serif}
.sat-focus-head p{margin:0;color:#788792;font-size:11px}
.sat-focus-tracks{display:flex;gap:8px;flex-wrap:wrap;margin:15px 0 12px}
.sat-focus-tracks button{display:flex;flex-direction:column;gap:4px;padding:10px 13px;border:1px solid #dfe5ec;border-radius:10px;background:#fff;text-align:left;cursor:pointer;transition:.16s}
.sat-focus-tracks button.active{border-color:#7085bb;background:#eaf0fb;box-shadow:0 0 0 2px #7085bb18}
.sat-focus-tracks strong{font-size:11px;color:#3d5266}
.sat-focus-tracks small{font-size:9px;color:#82909b}
.sat-focus-idle{padding:11px 13px;border-radius:10px;background:#ffffffaa;color:#75838e;font-size:11px}
.sat-focus-player{display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,460px) auto;align-items:center;gap:12px;padding:12px;border-radius:12px;background:#fff;border:1px solid #e1e7ee}
.sat-focus-playing strong,.sat-focus-playing small{display:block}
.sat-focus-playing strong{font-size:12px;color:#344d62}
.sat-focus-playing small{margin-top:5px;color:#83909a;font-size:10px;line-height:1.5}
.sat-focus-player iframe{width:100%;height:90px;border:0;border-radius:8px;background:#111}
.sat-focus-stop{padding:9px 12px;border:1px solid #e1e7ec;border-radius:9px;background:#f7f9fb;color:#60758a;font-size:10px;font-weight:800;cursor:pointer}
@media(max-width:700px){.sat-focus-player{grid-template-columns:1fr}.sat-focus-player iframe{height:110px}.sat-focus-tracks button{flex:1 1 calc(50% - 8px)}}

```


---

## FILE: `src/SATMaths.tsx`

```tsx
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, ChevronDown, ChevronUp, Download, ExternalLink, FileText, PlayCircle, Target } from 'lucide-react';
import './SATMaths.css';

type Question = { prompt:string; choices:string[]; answer:number; explanation:string };
type Skill = { id:string; domain:string; title:string; level:string; lesson:string[]; example:string; question:Question; video:string };
const skills:Skill[] = [
 {id:'linear',domain:'Algebra',title:'Linear equations in one variable',level:'Foundations',lesson:['A linear equation has a variable raised only to the first power. Your goal is to isolate the variable while keeping both sides balanced.','Use inverse operations in reverse order: undo addition or subtraction first, then multiplication or division. Whatever you do to one side, do to the other.'],example:'Solve 3x + 5 = 20. Subtract 5 from both sides: 3x = 15. Divide by 3: x = 5. Check: 3(5) + 5 = 20.',question:{prompt:'If 4x − 7 = 21, what is x?',choices:['5','6','7','8'],answer:2,explanation:'Add 7 to both sides to get 4x = 28. Divide by 4: x = 7.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+linear+equations+short+lesson'},
 {id:'systems',domain:'Algebra',title:'Systems of linear equations',level:'Medium',lesson:['A system is a set of equations that share variables. Its solution is the value or ordered pair that makes every equation true.','You can solve by substitution (replace a variable using an equivalent expression) or elimination (add/subtract equations to remove a variable).'],example:'If y = 2x and x + y = 12, substitute 2x for y: 3x = 12, so x = 4 and y = 8.',question:{prompt:'If y = x + 2 and 2x + y = 11, what is x?',choices:['2','3','4','5'],answer:1,explanation:'Substitute y = x + 2: 2x + x + 2 = 11, so 3x = 9 and x = 3.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+systems+of+equations+lesson'},
 {id:'functions',domain:'Advanced Math',title:'Functions and function notation',level:'Foundations',lesson:['A function assigns exactly one output to each allowed input. In f(x), the letter x is the input and f(x) is the output.','To evaluate a function, replace every x with the given input and simplify using order of operations.'],example:'If f(x) = 2x² − 3, then f(2) = 2(2²) − 3 = 8 − 3 = 5.',question:{prompt:'If f(x) = 3x − 4, what is f(5)?',choices:['9','11','15','19'],answer:1,explanation:'Substitute 5 for x: f(5) = 3(5) − 4 = 15 − 4 = 11.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+functions+function+notation'},
 {id:'quadratics',domain:'Advanced Math',title:'Quadratic equations',level:'Medium',lesson:['A quadratic equation has a squared variable and can be written ax² + bx + c = 0, where a is not zero.','Common methods include factoring, completing the square and the quadratic formula. If a quadratic factors, use the zero-product property: set each factor equal to zero.'],example:'x² − 5x + 6 = 0 factors as (x − 2)(x − 3) = 0, so x = 2 or x = 3.',question:{prompt:'What are the solutions of x² − 7x + 12 = 0?',choices:['2 and 6','3 and 4','−3 and −4','1 and 12'],answer:1,explanation:'Factor: (x − 3)(x − 4) = 0. Therefore x = 3 or x = 4.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+quadratic+equations+lesson'},
 {id:'ratios',domain:'Problem Solving & Data Analysis',title:'Ratios, rates and proportions',level:'Foundations',lesson:['A ratio compares quantities by division. A rate compares quantities with different units, such as kilometres per hour.','Equivalent ratios are formed by multiplying or dividing both terms by the same nonzero number. Set up proportions with matching units in corresponding positions.'],example:'If 3 notebooks cost $6, then 1 notebook costs $2. At the same rate, 5 notebooks cost $10.',question:{prompt:'A recipe uses 4 cups of flour for 10 servings. How many cups are needed for 15 servings?',choices:['5','6','7','8'],answer:1,explanation:'The scale factor is 15 ÷ 10 = 1.5. Multiply 4 by 1.5 to get 6 cups.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+ratios+rates+proportions'},
 {id:'percent',domain:'Problem Solving & Data Analysis',title:'Percentages and percent change',level:'Medium',lesson:['A percent is a rate per 100. Convert a percent to a decimal by dividing by 100. To find p% of a quantity, multiply the quantity by p/100.','Percent change = (new value − original value) ÷ original value × 100%. A decrease produces a negative result.'],example:'A $80 item increases by 15%. The increase is 0.15 × 80 = $12, so the new price is $92.',question:{prompt:'A value rises from 40 to 50. What is the percent increase?',choices:['10%','20%','25%','40%'],answer:2,explanation:'The increase is 10. Divide by the original 40: 10/40 = 0.25 = 25%.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+percent+change+lesson'},
 {id:'geometry',domain:'Geometry & Trigonometry',title:'Area, volume and geometric relationships',level:'Foundations',lesson:['Memorise core formulas: rectangle area = lw; triangle area = ½bh; circle area = πr²; rectangular-prism volume = lwh.','Draw and label a diagram. Check that lengths use consistent units and that an area answer uses square units while volume uses cubic units.'],example:'A triangle has base 10 and height 6. Its area is ½ × 10 × 6 = 30 square units.',question:{prompt:'A circle has radius 3. What is its area?',choices:['3π','6π','9π','12π'],answer:2,explanation:'Area = πr² = π × 3² = 9π square units.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+geometry+area+volume'},
 {id:'trig',domain:'Geometry & Trigonometry',title:'Right-triangle trigonometry',level:'Advanced',lesson:['For an acute angle θ in a right triangle: sin θ = opposite/hypotenuse, cos θ = adjacent/hypotenuse, and tan θ = opposite/adjacent.','Identify the angle first, label the sides relative to that angle, then choose the ratio that uses the known and required sides.'],example:'If the opposite side is 6 and the hypotenuse is 10, sin θ = 6/10 = 0.6.',question:{prompt:'In a right triangle, the opposite side to θ is 5 and the hypotenuse is 13. What is sin θ?',choices:['5/12','12/13','5/13','13/5'],answer:2,explanation:'Sine is opposite divided by hypotenuse, so sin θ = 5/13.'},video:'https://www.youtube.com/results?search_query=Khan+Academy+SAT+Math+right+triangle+trigonometry'}
];
type FocusTrack = { id:string; name:string; style:string; videoId:string; description:string };
const focusTracks:FocusTrack[] = [
 {id:'lofi',name:'Soft Lo-fi Study Beats',style:'Lo-fi · mellow beats',videoId:'pe0UjxjNfLY',description:'Gentle instrumental beats for steady study.'},
 {id:'handpan',name:'Handpan & Flute',style:'Handpan · ambient',videoId:'p4mYhEGC7Z4',description:'Slow handpan and flute textures.'},
 {id:'piano',name:'Felt Piano & Cello',style:'Piano · strings',videoId:'65J3eJH_yMY',description:'Quiet, lyric-free piano and cello.'},
 {id:'ambient',name:'Rainy Deep Focus',style:'Ambient · rain',videoId:'xJmw-kzd9uo',description:'Soft rain ambience for calm reading.'},
 {id:'chill',name:'Chill Instrumental',style:'Lo-fi · instrumental',videoId:'PSvcVB8uV0g',description:'Slow instrumental background music.'},
];
const papers = Array.from({length:8},(_,i)=>{const n=i+4;return {n,test:`https://satsuite.collegeboard.org/media/pdf/sat-practice-test-${n}-digital.pdf`,scoring:`https://satsuite.collegeboard.org/media/pdf/scoring-sat-practice-test-${n}-digital.pdf`,answers:`https://satsuite.collegeboard.org/media/pdf/sat-practice-test-${n}-answers-digital.pdf`};});

export default function SATMaths({onBack}:{onBack:()=>void}) {
 const [active,setActive]=useState<string|null>(null);
 const [lessonDone,setLessonDone]=useState<Record<string,boolean>>(()=>{try{return JSON.parse(localStorage.getItem('isomo_sat_maths_lessons_v1')||'{}');}catch{return {};}});
 const [answers,setAnswers]=useState<Record<string,number>>(()=>{try{return JSON.parse(localStorage.getItem('isomo_sat_maths_answers_v1')||'{}');}catch{return {};}});
 const [submitted,setSubmitted]=useState<Record<string,boolean>>(()=>{try{return JSON.parse(localStorage.getItem('isomo_sat_maths_submitted_v1')||'{}');}catch{return {};}});
 const [preview,setPreview]=useState<{title:string;url:string}|null>(null);
 useEffect(()=>{try{localStorage.setItem('isomo_sat_maths_lessons_v1',JSON.stringify(lessonDone));}catch{/* Storage may be unavailable; lessons still work for this session. */}},[lessonDone]);
 useEffect(()=>{try{localStorage.setItem('isomo_sat_maths_answers_v1',JSON.stringify(answers));}catch{/* Storage may be unavailable; answers still work for this session. */}},[answers]);
 useEffect(()=>{try{localStorage.setItem('isomo_sat_maths_submitted_v1',JSON.stringify(submitted));}catch{/* Storage may be unavailable; results still work for this session. */}},[submitted]);
 const current=skills.find(s=>s.id===active);
 const completed=useMemo(()=>Object.values(submitted).filter(Boolean).length,[submitted]);
 const submit=(id:string)=>setSubmitted(p=>({...p,[id]:true}));
 return <main className="page sat-maths-page">
  <div className="sat-maths-top"><button className="btn outline" onClick={active?()=>setActive(null):onBack}><ArrowLeft size={16}/> {active?'All SAT Maths skills':'Back to SAT World'}</button><span className="sat-maths-kicker"><CalculatorIcon/> ISOMO ACADEMY · SAT MATHS</span></div>
  {!current ? <>
   <header className="sat-maths-hero"><div><span className="sat-maths-eyebrow">COLLEGE READINESS · MATHS</span><h1>Master SAT Maths.</h1><p>Learn the concept first, watch a focused video, then test your understanding with a skill-specific quiz.</p><div className="sat-maths-stats"><span><strong>{skills.length}</strong> skill lessons</span><span><strong>{completed}</strong> quizzes submitted</span><span><strong>4</strong> content domains</span></div></div><div className="sat-maths-hero-icon">∑</div></header>
   {['Algebra','Advanced Math','Problem Solving & Data Analysis','Geometry & Trigonometry'].map(domain=><section className="sat-maths-domain" key={domain}><div className="sat-maths-domain-heading"><h2>{domain}</h2><span>{skills.filter(s=>s.domain===domain).length} skills</span></div><div className="sat-maths-skill-grid">{skills.filter(s=>s.domain===domain).map(skill=><button className="sat-maths-skill" key={skill.id} onClick={()=>setActive(skill.id)}><span className="sat-maths-skill-top"><BookOpen size={17}/>{skill.level}</span><strong>{skill.title}</strong><small>{lessonDone[skill.id]?'Lesson completed · quiz unlocked':'Lesson → worked example → quiz'}</small><em>Open lesson <span>→</span></em></button>)}</div></section>)}
   <section className="sat-maths-resource"><div className="sat-maths-resource-heading"><div><span className="sat-maths-eyebrow">OFFICIAL PRACTICE LIBRARY</span><h2>Free SAT practice papers</h2><p>Preview a paper in the app or download the original PDF to your computer. Each available bundle includes a test, scoring guide and answer explanations.</p></div><FileText size={30}/></div><div className="sat-maths-paper-grid">{papers.map(p=><article className="sat-maths-paper" key={p.n}><strong>SAT Practice Test {p.n}</strong><small>Official College Board · PDF bundle</small><div><button onClick={()=>setPreview({title:`SAT Practice Test ${p.n}`,url:p.test})}><BookOpen size={14}/> Preview</button><a href={p.test} target="_blank" rel="noreferrer" download><Download size={14}/> Test PDF</a></div><div className="sat-maths-paper-links"><a href={p.scoring} target="_blank" rel="noreferrer">Scoring guide</a><a href={p.answers} target="_blank" rel="noreferrer">Answer explanations</a></div></article>)}</div><p className="sat-maths-note">These are official College Board paper practice tests, which are nonadaptive. For the current digital test experience, use the official Bluebook practice tests.</p><div className="sat-maths-external"><a href="https://satsuite.collegeboard.org/practice/practice-tests/paper" target="_blank" rel="noreferrer"><ExternalLink size={14}/> College Board: all official paper practice resources</a><a href="https://satsuite.collegeboard.org/practice/practice-tests/bluebook" target="_blank" rel="noreferrer"><ExternalLink size={14}/> Digital practice tests in Bluebook</a><a href="https://www.khanacademy.org/test-prep/digital-sat" target="_blank" rel="noreferrer"><ExternalLink size={14}/> Free Official SAT Prep on Khan Academy</a></div></section>
  </>: <section className="sat-maths-lesson"><div className="sat-maths-lesson-heading"><span className="sat-maths-eyebrow">{current.domain} · {current.level}</span><h1>{current.title}</h1><p>Work through the lesson and example before unlocking the quiz.</p></div><article className="sat-maths-lesson-card"><h2><BookOpen size={19}/> Lesson</h2>{current.lesson.map((p,i)=><p key={i}>{p}</p>)}<div className="sat-maths-example"><strong>Worked example</strong><p>{current.example}</p></div><div className="sat-maths-video"><div><PlayCircle size={21}/><span><strong>Short video lesson</strong><small>Open a focused Khan Academy SAT Maths video search.</small></span></div><a href={current.video} target="_blank" rel="noreferrer">Watch on YouTube <ExternalLink size={14}/></a></div><button className="sat-maths-complete" onClick={()=>setLessonDone(p=>({...p,[current.id]:true}))}><CheckCircle2 size={17}/>{lessonDone[current.id]?'Lesson completed':'I have finished this lesson'}</button></article>
    <article className={`sat-maths-quiz ${lessonDone[current.id]?'unlocked':'locked'}`}><h2><Target size={19}/> Skill quiz</h2>{!lessonDone[current.id]?<p>Complete the lesson above to unlock this quiz.</p>:<><p>{current.question.prompt}</p><div className="sat-maths-options">{current.question.choices.map((choice,i)=><button key={choice} className={answers[current.id]===i?'selected':''} onClick={()=>{setAnswers(p=>({...p,[current.id]:i}));setSubmitted(p=>({...p,[current.id]:false}));}}>{String.fromCharCode(65+i)}. {choice}</button>)}</div><button className="sat-maths-submit" disabled={answers[current.id]===undefined} onClick={()=>submit(current.id)}>Check answer</button>{submitted[current.id]&&<div className={`sat-maths-feedback ${answers[current.id]===current.question.answer?'correct':'incorrect'}`}><strong>{answers[current.id]===current.question.answer?'Correct!':'Not quite — review the explanation.'}</strong><p>{current.question.explanation}</p></div>}</>}</article>
   </section>}
   {preview&&<div className="sat-maths-modal" role="dialog" aria-modal="true" aria-label={preview.title}><div className="sat-maths-modal-head"><strong>{preview.title}</strong><div><a href={preview.url} target="_blank" rel="noreferrer"><Download size={15}/> Download PDF</a><button onClick={()=>setPreview(null)} aria-label="Close preview">✕</button></div></div><iframe src={preview.url} title={preview.title+' PDF preview'}/></div>}
 </main>;
}
function CalculatorIcon(){return <span className="sat-maths-calculator">∑</span>}

```


---

## FILE: `src/SATQuest.tsx`

```tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Calculator, Clock3, Trophy, Target, Zap, RotateCcw, CheckCircle2, XCircle, Lightbulb, BarChart3 } from 'lucide-react';

type Section='Reading & Writing'|'Math';
type Question={id:string;section:Section;domain:string;skill:string;difficulty:'Easy'|'Medium'|'Hard';prompt:string;passage?:string;choices:string[];answer:number;explanation:string};
const BANK:Question[]=[
{id:'rw1',section:'Reading & Writing',domain:'Information and Ideas',skill:'Central ideas',difficulty:'Medium',passage:'Ecologist Mara Chen compared two restored wetlands. The older wetland contained more plant species, but the younger wetland absorbed nearly as much stormwater because its dense root network slowed runoff.',prompt:'Which choice best states the main idea of the text?',choices:['A wetland’s age is the only reliable predictor of its ecological value.','Different ecological measures can reveal strengths in wetlands of different ages.','Plant diversity has little relationship to stormwater absorption.','Restoration projects should prioritize older wetlands.'],answer:1,explanation:'The passage contrasts plant diversity with stormwater absorption to show that the wetlands perform differently across measures. Choice B captures that comparison without overgeneralizing.'},
{id:'rw2',section:'Reading & Writing',domain:'Craft and Structure',skill:'Words in context',difficulty:'Medium',prompt:'In the sentence “The historian’s account is **qualified**, acknowledging both the policy’s achievements and its limitations,” the word “qualified” most nearly means',choices:['certified as accurate','restricted by a condition','carefully balanced','expressed with confidence'],answer:2,explanation:'The clues “both achievements and limitations” show that the account is nuanced and balanced, not unreservedly positive or negative.'},
{id:'rw3',section:'Reading & Writing',domain:'Expression of Ideas',skill:'Transitions',difficulty:'Easy',prompt:'The first trial produced promising results. ___, the researchers repeated the experiment with a larger sample to determine whether the effect was consistent.',choices:['For example','Nevertheless','Accordingly','Meanwhile'],answer:2,explanation:'The second sentence describes an action taken as a result of the promising but preliminary findings. “Accordingly” expresses that logical consequence.'},
{id:'rw4',section:'Reading & Writing',domain:'Standard English Conventions',skill:'Subject-verb agreement',difficulty:'Medium',prompt:'Neither the lab assistants nor the lead researcher ___ willing to publish the preliminary findings.',choices:['were','are','was','have been'],answer:2,explanation:'With “neither…nor,” the verb agrees with the nearer subject. “Lead researcher” is singular, so “was” is correct.'},
{id:'rw5',section:'Reading & Writing',domain:'Information and Ideas',skill:'Inferences',difficulty:'Hard',passage:'When the city replaced several asphalt lots with permeable paving, the volume of water entering nearby drains declined. Yet measurements taken during the driest months showed little change in soil moisture beneath the new surfaces.',prompt:'Which inference is best supported by the text?',choices:['Permeable paving may reduce runoff without substantially increasing soil moisture in every season.','The city’s drains were designed to measure soil moisture.','Permeable paving is ineffective during rainy months.','The asphalt lots previously supplied most of the region’s groundwater.'],answer:0,explanation:'The evidence supports reduced drain runoff, while the dry-season measurements show little change in soil moisture. Choice A preserves both findings and avoids claiming more than the passage establishes.'},
{id:'rw6',section:'Reading & Writing',domain:'Craft and Structure',skill:'Text structure',difficulty:'Hard',passage:'Some critics attribute the decline of neighborhood bookstores solely to online retail. However, archival sales records show that many stores had begun losing customers years before online shopping became widespread. Rising commercial rents and changing commuting patterns may also have contributed.',prompt:'What is the primary function of the second sentence?',choices:['It presents evidence that complicates a single-cause explanation.','It introduces a solution to rising commercial rents.','It restates the critics’ position in different words.','It describes how online retailers advertise.'],answer:0,explanation:'The archival records indicate that the decline began before online shopping was widespread, challenging the claim that online retail alone caused it.'},
{id:'rw7',section:'Reading & Writing',domain:'Standard English Conventions',skill:'Punctuation',difficulty:'Medium',prompt:'The observatory’s newest instrument, ___, can detect faint signals from distant stars.',choices:['a highly sensitive spectrometer','a highly sensitive spectrometer,','a highly sensitive spectrometer;','a highly sensitive spectrometer:'],answer:0,explanation:'The noun phrase is a nonessential appositive introduced and closed by the existing commas. No additional punctuation is needed after “spectrometer.”'},
{id:'rw8',section:'Reading & Writing',domain:'Expression of Ideas',skill:'Rhetorical synthesis',difficulty:'Hard',passage:'A student is writing about urban tree planting. Notes: • A 2022 study measured summer surface temperatures on two city blocks. • The block with 40% tree canopy was 3°C cooler on average than the block with 10% canopy. • The study did not measure winter temperatures.',prompt:'The student wants to emphasize a finding while accurately limiting its scope. Which choice best uses the notes?',choices:['The study proves that planting trees lowers temperatures in every season.','In summer, the block with greater tree canopy was 3°C cooler on average, according to the 2022 study.','The 2022 study found that trees have no effect on winter temperatures.','Every city block should have exactly 40% tree canopy.'],answer:1,explanation:'Choice B reports the measured summer comparison and does not make claims about winter or all locations.'},
{id:'rw9',section:'Reading & Writing',domain:'Standard English Conventions',skill:'Verb tense',difficulty:'Easy',prompt:'By the time the exhibition opens next month, the conservators ___ the restoration of all twelve paintings.',choices:['complete','completed','will have completed','are completing yesterday'],answer:2,explanation:'“By the time…opens next month” establishes a future deadline. The future perfect “will have completed” describes an action finished before that point.'},
{id:'rw10',section:'Reading & Writing',domain:'Craft and Structure',skill:'Comparing perspectives',difficulty:'Hard',passage:'Text 1: “Remote work can widen access to specialized jobs for people who live far from major employment centers.” Text 2: “Although remote work expands geographic access, employees new to a field may lose informal mentoring that often occurs in shared workplaces.”',prompt:'How would the author of Text 2 most likely respond to Text 1?',choices:['By rejecting the claim that remote work changes geographic access.','By agreeing that remote work expands access while identifying a possible trade-off.','By arguing that informal mentoring is unrelated to career development.','By claiming that specialized jobs exist only in large cities.'],answer:1,explanation:'Text 2 acknowledges the access benefit but adds a concern about informal mentoring, so it qualifies rather than rejects Text 1.'},
{id:'m1',section:'Math',domain:'Algebra',skill:'Linear equations',difficulty:'Easy',prompt:'A streaming service charges a fixed monthly fee plus $3 for each rental. A customer who rents 4 films pays $23. What is the fixed monthly fee?',choices:['$8','$11','$12','$15'],answer:1,explanation:'Let f be the fixed fee. f + 3(4) = 23, so f = 23 − 12 = $11.'},
{id:'m2',section:'Math',domain:'Advanced Math',skill:'Quadratics',difficulty:'Medium',prompt:'The function f(x)=x²−6x+5 has what minimum value?',choices:['−9','−4','−1','5'],answer:1,explanation:'Complete the square: x²−6x+5=(x−3)²−4. Since the square is at least 0, the minimum is −4.' ,},
{id:'m3',section:'Math',domain:'Problem-Solving and Data Analysis',skill:'Percentages',difficulty:'Medium',prompt:'A jacket’s price is increased by 20% and then discounted by 20%. Compared with the original price, the final price is',choices:['the same','4% lower','4% higher','8% lower'],answer:1,explanation:'If the original price is 100, the increase gives 120. A 20% discount on 120 is 24, leaving 96. The final price is 4% lower.'},
{id:'m4',section:'Math',domain:'Geometry and Trigonometry',skill:'Circle geometry',difficulty:'Medium',prompt:'A circle has circumference 10π centimeters. What is its area, in square centimeters?',choices:['5π','10π','20π','25π'],answer:3,explanation:'C=2πr, so 10π=2πr and r=5. Area=πr²=25π.'},
{id:'m5',section:'Math',domain:'Algebra',skill:'Systems of equations',difficulty:'Hard',prompt:'If 2x+3y=19 and x−y=2, what is the value of x+y?',choices:['5','7','8','9'],answer:2,explanation:'From x−y=2, x=y+2. Substitute: 2(y+2)+3y=19, so 5y=15 and y=3; x=5. Thus x+y=8.'},
{id:'m6',section:'Math',domain:'Advanced Math',skill:'Exponential functions',difficulty:'Hard',prompt:'A population is modeled by P(t)=500(1.08)^t, where t is the number of years. Which statement best describes the model?',choices:['The population increases by 8 people each year.','The population increases by 8% each year.','The population starts at 8 and increases by 500% each year.','The population decreases by 8% each year.'],answer:1,explanation:'In an exponential model a(1+r)^t, the base 1.08 represents a growth factor of 1+0.08, or 8% growth per year.'},
{id:'m7',section:'Math',domain:'Problem-Solving and Data Analysis',skill:'Mean and data',difficulty:'Easy',prompt:'The mean of 5 numbers is 14. If a sixth number, 20, is added, what is the new mean?',choices:['14','15','16','17'],answer:1,explanation:'The original sum is 5×14=70. Add 20 to get 90; divide by 6 to get a new mean of 15.'},
{id:'m8',section:'Math',domain:'Geometry and Trigonometry',skill:'Right triangles',difficulty:'Hard',prompt:'A right triangle has legs of lengths 9 and 12. What is the length of its hypotenuse?',choices:['13','14','15','18'],answer:2,explanation:'By the Pythagorean theorem, c²=9²+12²=81+144=225, so c=15.'},
{id:'m9',section:'Math',domain:'Algebra',skill:'Inequalities',difficulty:'Medium',prompt:'If 4−3x < 16, which statement gives the solution?',choices:['x < −4','x > −4','x < 4','x > 4'],answer:1,explanation:'Subtract 4: −3x<12. Divide by −3 and reverse the inequality: x>−4.'},
{id:'m10',section:'Math',domain:'Advanced Math',skill:'Equivalent expressions',difficulty:'Medium',prompt:'Which expression is equivalent to (x+4)²−(x−4)²?',choices:['8x','16x','x²+16','2x²+32'],answer:1,explanation:'Use the difference of squares: [(x+4)−(x−4)][(x+4)+(x−4)]=(8)(2x)=16x.'},
{id:'m11',section:'Math',domain:'Problem-Solving and Data Analysis',skill:'Rates',difficulty:'Hard',prompt:'A machine produces 180 parts in 12 minutes at a constant rate. At that rate, how many parts does it produce in 35 minutes?',choices:['420','480','525','540'],answer:2,explanation:'The rate is 180÷12=15 parts per minute. In 35 minutes it produces 15×35=525 parts.'},
{id:'m12',section:'Math',domain:'Geometry and Trigonometry',skill:'Area',difficulty:'Medium',prompt:'A rectangle has perimeter 34 cm and length 10 cm. What is its area?',choices:['60 cm²','65 cm²','70 cm²','80 cm²'],answer:2,explanation:'2(L+W)=34, so L+W=17. With L=10, W=7. Area=10×7=70 cm².'}
];
const shuffle=<T,>(a:T[])=>[...a].sort(()=>Math.random()-.5);
type Stats={best:number;attempts:number;correct:number;domains:Record<string,{right:number;total:number}>};
export default function SATQuest({onBack,userId}:{onBack:()=>void;userId:string}){
 const [section,setSection]=useState<Section>('Reading & Writing'),[screen,setScreen]=useState<'home'|'quiz'|'result'>('home'),[questions,setQuestions]=useState<Question[]>([]),[index,setIndex]=useState(0),[chosen,setChosen]=useState<number|null>(null),[answers,setAnswers]=useState<(number|null)[]>([]),[seconds,setSeconds]=useState(600),[timed,setTimed]=useState(true),[showExplain,setShowExplain]=useState(false);
 const storageKey='isomo-satquest-'+(userId||'guest');
 const recorded=useRef(false);
 const [stats,setStats]=useState<Stats>(()=>{try{return JSON.parse(localStorage.getItem(storageKey)||'')||{best:0,attempts:0,correct:0,domains:{}}}catch{return {best:0,attempts:0,correct:0,domains:{}}}});
 const current=questions[index];
 const score=answers.reduce((n,a,i)=>n+(a===questions[i]?.answer?1:0),0);
 const sectionStats=(s:Section)=>{const qs=questions.filter(q=>q.section===s);const right=qs.filter(q=>answers[questions.indexOf(q)]===q.answer).length;return {right,total:qs.length,pct:qs.length?Math.round(right/qs.length*100):0};};
 const finish=useCallback((finalAnswers:(number|null)[]=answers)=>{if(recorded.current)return;recorded.current=true;const total=finalAnswers.length,right=finalAnswers.reduce((n,a,i)=>n+(a===questions[i]?.answer?1:0),0);setStats(old=>{const domains={...old.domains};questions.forEach((q,i)=>{const d=domains[q.domain]||{right:0,total:0};d.total++;if(finalAnswers[i]===q.answer)d.right++;domains[q.domain]=d;});return {...old,attempts:old.attempts+1,correct:old.correct+right,best:Math.max(old.best,Math.round(right/Math.max(1,total)*100)),domains};});setScreen('result');},[answers,questions]);
 useEffect(()=>{localStorage.setItem(storageKey,JSON.stringify(stats));},[stats,storageKey]);
 useEffect(()=>{if(screen!=='quiz'||!timed||showExplain)return;if(seconds<=0){finish();return;}const id=window.setInterval(()=>setSeconds(s=>s-1),1000);return()=>window.clearInterval(id);},[screen,timed,showExplain,seconds,finish]);
 const begin=(s:Section,review=false)=>{const pool=review?BANK.filter(q=>answers.some((a,i)=>a!==null&&a!==questions[i]?.answer&&q.id===questions[i]?.id)):BANK.filter(q=>q.section===s);const selected=shuffle(pool).slice(0,10);recorded.current=false;setSection(s);setQuestions(selected);setAnswers(Array(selected.length).fill(null));setIndex(0);setChosen(null);setShowExplain(false);setSeconds(600);setTimed(true);setScreen('quiz');};
 const beginComplete=()=>{const selected=shuffle(BANK);recorded.current=false;setSection('Reading & Writing');setQuestions(selected);setAnswers(Array(selected.length).fill(null));setIndex(0);setChosen(null);setShowExplain(false);setSeconds(1800);setTimed(true);setScreen('quiz');};
 const submit=()=>{if(!current||chosen===null)return;const next=[...answers];next[index]=chosen;setAnswers(next);setShowExplain(true);};
 const advance=()=>{if(index+1>=questions.length){finish(answers);return;}setIndex(i=>i+1);setChosen(null);setShowExplain(false);};

 const format=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 const missed=questions.filter((q,i)=>answers[i]!==q.answer);
 const accuracy=questions.length?Math.round(score/questions.length*100):0;
 return <div className="page arcade-page"><style>{`
 .satq{max-width:920px;margin:0 auto;padding:clamp(14px,3vw,28px);border-radius:26px;background:radial-gradient(circle at 85% 0%,#345b91,#172c52 48%,#101a31);color:#f8fbff;box-shadow:0 20px 55px #06112655;border:1px solid #5775ad}
 .satq button{font:inherit}.satq button:focus-visible{outline:3px solid #f8d778;outline-offset:3px}.satq-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.satq-title{font-size:clamp(24px,5vw,36px);font-weight:1000;letter-spacing:-.7px}.satq-sub{color:#c5d7ff;font-size:13px}.satq-btn{border:1px solid #7189bc;background:#283f6d;color:#fff;padding:10px 14px;border-radius:12px;min-height:43px;display:inline-flex;align-items:center;gap:8px;justify-content:center;font-weight:800;cursor:pointer}.satq-primary{background:linear-gradient(135deg,#ffe08a,#f5b94f);color:#28233c;border:0}.satq-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin:22px 0}.satq-card{background:linear-gradient(145deg,#ffffff18,#ffffff09);border:1px solid #9eb9ee44;border-radius:19px;padding:18px;text-align:left;color:white;cursor:pointer}.satq-card:hover{transform:translateY(-2px);background:#ffffff20}.satq-card h3{font-size:20px;margin:10px 0 5px}.satq-card p{font-size:13px;color:#c8d8f5;line-height:1.5}.satq-metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.satq-metric{background:#ffffff12;border:1px solid #ffffff20;border-radius:14px;text-align:center;padding:12px}.satq-metric small{display:block;color:#c5d7ff;font-size:11px;letter-spacing:1px}.satq-metric b{font-size:23px}.satq-progress{height:7px;background:#ffffff22;border-radius:20px;overflow:hidden;margin:12px 0}.satq-progress span{display:block;height:100%;background:linear-gradient(90deg,#67e8d0,#7db6ff);border-radius:20px}.satq-question{background:#fff;color:#17233b;border-radius:18px;padding:clamp(18px,3vw,28px);margin-top:16px}.satq-passage{padding:14px 16px;background:#f0f4fb;border-left:4px solid #718bcb;border-radius:8px;color:#35435c;line-height:1.65;margin:14px 0}.satq-prompt{font-size:18px;font-weight:750;line-height:1.6}.satq-choice{width:100%;display:flex;gap:12px;align-items:flex-start;text-align:left;padding:13px;border:1px solid #d5ddec;background:#fff;color:#24334e;border-radius:12px;margin-top:9px;cursor:pointer}.satq-choice.selected{border:2px solid #587bd1;background:#edf3ff}.satq-choice.correct{border:2px solid #1b9b73;background:#e9faf3}.satq-choice.wrong{border:2px solid #d85e67;background:#fff0f0}.satq-letter{width:27px;height:27px;flex:none;border-radius:50%;background:#edf1f8;display:grid;place-items:center;font-weight:900}.satq-feedback{padding:14px;border-radius:12px;margin-top:14px;line-height:1.55}.satq-feedback.good{background:#e8faf2;color:#145e49}.satq-feedback.bad{background:#fff1f0;color:#8d3037}.satq-domain{font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#d6e2ff;font-weight:850}.satq-bar{height:8px;border-radius:10px;background:#ffffff24;overflow:hidden}.satq-bar span{display:block;height:100%;background:#69e0c6}.satq-result{text-align:center;padding:24px 8px}.satq-result strong{font-size:54px}.satq-muted{color:#c6d5f1;font-size:13px}@media(max-width:500px){.satq-metric{padding:9px 4px}.satq-metric b{font-size:19px}.satq-question{padding:15px}.satq-prompt{font-size:16px}}
 `}</style>
 <section className="satq">
 <div className="satq-head"><button className="satq-btn" onClick={screen==='home'?onBack:()=>setScreen('home')}><ArrowLeft size={17}/> {screen==='home'?'SAT World':'SAT Quest'}</button><div style={{textAlign:'center'}}><div className="satq-title">🎓 SAT QUEST</div><div className="satq-sub">PRACTISE SMART · BUILD CONFIDENCE · LEVEL UP</div></div><span style={{fontSize:12,color:'#d7e3ff',fontWeight:800}}>ISOMO ACADEMY</span></div>
 {screen==='home'&&<><div style={{marginTop:24,textAlign:'center'}}><div style={{fontSize:42}}>🚀</div><h2 style={{fontSize:25,margin:'6px 0'}}>Your SAT training ground</h2><p className="satq-muted" style={{maxWidth:620,margin:'0 auto'}}>Short, focused practice in the two digital SAT sections. Learn from every answer, target weak skills and improve your pace.</p></div>
 <div className="satq-metrics" style={{marginTop:22}}><div className="satq-metric"><small>SESSIONS</small><b>{stats.attempts}</b></div><div className="satq-metric"><small>BEST SCORE</small><b>{stats.best}%</b></div><div className="satq-metric"><small>QUESTIONS RIGHT</small><b>{stats.correct}</b></div></div>
 <div className="satq-grid"><button className="satq-card" onClick={beginComplete}><Trophy size={27} color="#ffe08a"/><h3>Complete two-section challenge</h3><p>Take on the complete current question bank across both SAT sections in one timed session. Review your results by section and skill.</p><span className="satq-btn satq-primary">Start 30-minute challenge <Zap size={15}/></span></button><button className="satq-card" onClick={()=>begin('Reading & Writing')}><BookOpen size={27} color="#9bd5ff"/><h3>Reading & Writing</h3><p>Central ideas, evidence, vocabulary in context, text structure, transitions, grammar and rhetorical synthesis.</p><span className="satq-btn satq-primary">Start practice <Zap size={15}/></span></button><button className="satq-card" onClick={()=>begin('Math')}><Calculator size={27} color="#9ce8ce"/><h3>Math</h3><p>Algebra, advanced math, problem-solving and data analysis, geometry and trigonometry.</p><span className="satq-btn satq-primary">Start practice <Zap size={15}/></span></button></div>
 <div style={{background:'#ffffff10',borderRadius:16,padding:16}}><div style={{display:'flex',alignItems:'center',gap:8,fontWeight:900}}><Target size={19}/> Your skill tracker</div>{['Information and Ideas','Craft and Structure','Expression of Ideas','Standard English Conventions','Algebra','Advanced Math','Problem-Solving and Data Analysis','Geometry and Trigonometry'].map(d=>{const s=stats.domains[d]||{right:0,total:0},pct=s.total?Math.round(s.right/s.total*100):0;return <div key={d} style={{marginTop:12}}><div style={{display:'flex',justifyContent:'space-between',fontSize:12,marginBottom:5}}><span>{d}</span><b>{s.total?pct+'%':'Not practised'}</b></div><div className="satq-bar"><span style={{width:pct+'%'}}/></div></div>})}</div>
 <p className="satq-muted" style={{textAlign:'center',marginTop:14}}>Original SAT-style practice questions; not official College Board test questions. The complete challenge currently uses this app's 22-question practice bank and is a shorter diagnostic—not a full-length official-format SAT simulation.</p></>}
 {screen==='quiz'&&current&&<><div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',marginTop:22,flexWrap:'wrap'}}><div><div className="satq-domain">{current.section} · {current.domain}</div><b>Question {index+1} of {questions.length}</b></div><div style={{display:'flex',alignItems:'center',gap:8,fontWeight:900,color:seconds<60?'#ffb5b5':'#fff'}}><Clock3 size={18}/>{format(seconds)}</div></div><div className="satq-progress"><span style={{width:((index+1)/questions.length*100)+'%'}}/></div>
 <div className="satq-question"><div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap',fontSize:12,color:'#65728b',fontWeight:850}}><span>{current.skill}</span><span>{current.difficulty} · {section==='Math'?'Calculator permitted where appropriate':'Read carefully'}</span></div>{current.passage&&<div className="satq-passage">{current.passage}</div>}<div className="satq-prompt">{current.prompt}</div><div style={{marginTop:12}}>{current.choices.map((c,i)=><button key={i} disabled={showExplain} className={'satq-choice'+(chosen===i?' selected':'')+(showExplain&&i===current.answer?' correct':'')+(showExplain&&chosen===i&&chosen!==current.answer?' wrong':'')} onClick={()=>setChosen(i)}><span className="satq-letter">{String.fromCharCode(65+i)}</span><span>{c}</span></button>)}</div>
 {showExplain&&<div className={'satq-feedback '+(chosen===current.answer?'good':'bad')}><b style={{display:'flex',alignItems:'center',gap:7}}>{chosen===current.answer?<CheckCircle2 size={18}/>:<XCircle size={18}/>} {chosen===current.answer?'Correct!':'Not quite. Review the reasoning.'}</b><p style={{margin:'7px 0 0'}}>{current.explanation}</p></div>}
 <div style={{display:'flex',justifyContent:'space-between',gap:10,marginTop:18,flexWrap:'wrap'}}><button className="satq-btn" onClick={()=>setScreen('home')}>Exit practice</button>{!showExplain?<button className="satq-btn satq-primary" disabled={chosen===null} onClick={submit}>Check answer</button>:<button className="satq-btn satq-primary" onClick={advance}>{index===questions.length-1?'See results':'Next question →'}</button>}</div></div>
 </>}
 {screen==='result'&&<div className="satq-result"><div style={{fontSize:52}}>🏅</div><h2 style={{fontSize:28}}>Practice complete!</h2><strong>{accuracy}%</strong><p className="satq-muted">{score} correct out of {questions.length} questions</p><div className="satq-metrics" style={{margin:'20px 0'}}><div className="satq-metric"><small>READING & WRITING</small><b>{sectionStats('Reading & Writing').pct}%</b><small>{sectionStats('Reading & Writing').right}/{sectionStats('Reading & Writing').total} correct</small></div><div className="satq-metric"><small>MATH</small><b>{sectionStats('Math').pct}%</b><small>{sectionStats('Math').right}/{sectionStats('Math').total} correct</small></div><div className="satq-metric"><small>OVERALL</small><b>{accuracy}%</b><small>{score}/{questions.length} correct</small></div></div><div className="satq-metrics" style={{margin:'0 0 20px'}}><div className="satq-metric"><small>CORRECT</small><b>{score}</b></div><div className="satq-metric"><small>TO REVIEW</small><b>{missed.length}</b></div><div className="satq-metric"><small>TIME LEFT</small><b>{format(seconds)}</b></div></div>
 <div style={{textAlign:'left',background:'#ffffff12',borderRadius:16,padding:16,marginBottom:18}}><h3 style={{marginTop:0}}>Review your answers</h3>{questions.map((q,i)=><div key={q.id} style={{padding:'11px 0',borderTop:'1px solid #ffffff20'}}><div style={{display:'flex',gap:8,alignItems:'center'}}>{answers[i]===q.answer?<CheckCircle2 color="#7be0bc" size={17}/>:<XCircle color="#ff9b9b" size={17}/>}<b style={{fontSize:13}}>Q{i+1} · {q.domain}</b></div><p style={{fontSize:13,margin:'5px 0',color:'#d9e5ff'}}>{q.prompt}</p><p style={{fontSize:12,margin:0,color:'#c5d7ff'}}>Correct: {q.choices[q.answer]}</p><p style={{fontSize:12,margin:'4px 0 0',color:'#c5d7ff'}}>{q.explanation}</p></div>)}</div>
 <div style={{display:'flex',justifyContent:'center',gap:9,flexWrap:'wrap'}}><button className="satq-btn" onClick={()=>setScreen('home')}>Dashboard</button><button className="satq-btn satq-primary" onClick={()=>begin(section)}>Try another set <RotateCcw size={16}/></button></div></div>}
 </section></div>;
}

```


---

## FILE: `src/SATVocabTrainer.tsx`

```tsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Clock3, RotateCcw, Search, Shuffle, Trophy, Upload } from 'lucide-react';

type Word = { word: string; pos: string; definition: string };
type Stats = { passed: number; delayed: number; failed: number; totalTime: number; streak: number; best: number; missed: string[] };
const RAW = "Abate|v|to become less active, less intense, or less in amount\nAbrupt|adj|sudden and unexpected\nAbysmal|adj|extremely bad\nAccommodate|v|to provide space or make adjustments\nAdept|adj|having knowledge or skill\nAdequate|adj|having sufficient qualifications to meet a purpose\nAdvent|n|the arrival or creation of something\nAllude|v|to make a secretive mention of something\nAmeliorate|v|to improve or make better\nAnalogous|adj|similar but not identical\nAnomaly|n|something different from the norm\nAntipathy|n|a strong feeling of dislike\nApex|n|the highest point of something\nArcane|adj|mysterious or known by few\nArduous|adj|difficult and requiring effort\nAustere|adj|extremely plain; stern; self-denying\nBenevolent|adj|kind, generous\nButtress|v|to support or strengthen\nCalibrate|v|to adjust for precision\nCandid|adj|direct, blunt\nCircumvent|v|to find a way around\nCompelling|adj|captivating or persuasive\nConceal|v|to hide or keep secret\nConcede|v|to admit or yield\nConsensus|n|general agreement\nConspicuous|adj|easily noticed or standing out\nContentious|adj|causing disagreement or debate\nContingent|adj|dependent on something else\nContrived|adj|artificial or overly planned\nCorroborate|v|to provide evidence for; to back up a claim\nCounteract|v|to work in opposition to\nDeceptive|adj|misleading or dishonest\nDefunct|adj|no longer existing or functional\nDemarcate|v|to set boundaries or distinguish\nDesultory|adj|lacking a clear plan or enthusiasm\nDeviate|v|to move away from a set path or norm\nDevise|v|to come up with (a plan)\nDiminish|v|to decrease in size or importance\nDisparage|v|to belittle or speak negatively about\nDisparate|adj|essentially different or unconnected\nDiverge|v|to move apart or differ\nDormant|adj|inactive but capable of becoming active\nEarnest|adj|serious and sincere\nEloquent|adj|having refined or expressive communication skills\nElusive|adj|hard to find or understand\nEvoke|v|to draw forth or call up\nExacerbate|v|to make a problem worse\nExemplify|v|to serve as a typical example of something\nExhaustive|adj|thorough and complete\nExtraneous|adj|unrelated or unnecessary\nFabricate|v|to invent or create, often dishonestly\nFoster|v|to encourage or promote development\nFruitless|adj|failing to achieve desired results\nGrapple|v|to struggle or wrestle with something\nHaphazard|adj|lacking organization or planning\nHinder|v|to obstruct or slow progress\nHoard|v|to accumulate and store excessively\nHomogeneous|adj|uniform or similar throughout\nImminent|adj|about to happen soon\nImpartial|adj|fair and not biased\nImpenetrable|adj|impossible to pass through\nImperceptible|adj|very slight or difficult to notice\nImplicit|adj|implied rather than stated directly\nImprovise|v|to create or perform spontaneously\nInadvertently|adv|unintentionally or by accident\nIncite|v|to encourage or stir up\nIndifference|n|lack of interest or concern\nIndisputable|adj|unable to be challenged or denied\nIneffectual|adj|not producing the desired effect\nInevitable|adj|certain to happen; unavoidable\nInhibit|v|to hinder or restrain\nInnocuous|adj|harmless or inoffensive\nIntangible|adj|not able to be touched or measured\nInterject|v|to insert a comment abruptly\nIntricate|adj|very detailed or complicated\nLatent|adj|present but not active\nMisanthropic|adj|disliking people or society\nMultifaceted|adj|having many aspects or features\nNuanced|adj|having subtle differences\nObscure|adj|not easily understood or seen\nObsolete|adj|no longer used; rare or uncommon\nOmnipotent|adj|almighty and all powerful\nOnset|n|the beginning or early stages\nOust|v|to remove or force out of a position\nOvershadow|v|to be more important than something else\nParamount|adj|predominant, superior, most important\nPaucity|n|a scarcity or lack\nPeripheral|adj|on the edge or outer part of something\nPragmatic|adj|practical and realistic\nPrecarious|adj|uncertain or unstable\nPreclude|v|to prevent from happening\nPredatory|adj|exploiting others for personal gain\nProlong|v|to extend in duration\nProponent|n|a supporter of a cause or idea\nPrudently|adv|in a wise or careful manner\nQuarrel|n|an angry argument or dispute\nRecalcitrant|adj|stubbornly resistant to authority\nRecant|v|to take back a previous statement\nRectify|v|to correct or fix something\nRefute|v|to prove false or incorrect\nReticent|adj|reluctant to share one's thoughts; reserved\nRudimentary|adj|basic or simple\nSanguine|adj|optimistic or hopeful\nScorn|v|to look down on with disdain\nScrutinize|v|to examine closely\nSkeptical|adj|doubtful or questioning\nSparingly|adv|in a restricted manner\nSpurious|adj|false or deceptive\nStark|adj|very plain; devoid of any details\nStymie|v|to hinder or block\nSubtle|adj|hard to detect or analyze\nSuccumb|v|to give in or surrender\nSuperficial|adj|shallow or lacking depth\nSurmise|v|to infer or guess\nSusceptible|adj|easily influenced or affected\nTenuous|adj|weak or insubstantial\nUbiquitous|adj|present everywhere\nUnderscore|v|to emphasize\nVerisimilitude|n|the appearance of being true or real\nVigilance|n|the action of keeping careful watch\nVolatile|adj|liable to change rapidly and unpredictably\nWaive|v|to give up a right or claim voluntarily\nWarranted|adj|justified or necessary\nAbstract|adj|existing purely in the mind; not actual reality\nAcceptable|adj|satisfactory or permissible\nAccidental|adj|happening by chance\nAccuracy|n|the quality of being correct or precise\nAcknowledge|v|to recognize or admit the truth\nAcquired|adj|gained through effort or experience\nAdapt|v|to adjust to new conditions\nAdhere|v|to stick to or follow closely\nAdjust|v|to modify or change slightly\nAdmire|v|to respect or look up to\nAdvantageous|adj|beneficial or useful\nAdvise|v|to recommend or give guidance\nAggravate|v|to worsen or intensify\nAggressive|adj|forceful or overly assertive\nAmbiguity|n|uncertainty or multiple interpretations\nAmbivalence|n|mixed or conflicting feelings\nAmplify|v|to increase in size or effect\nAmusing|adj|entertaining or humorous\nAnnotate|v|to add notes or comments\nAnnounce|v|to make a public statement\nAntagonistic|adj|showing hostility or opposition\nAntecedent|n|a preceding event or condition\nAnticipate|v|to expect or predict\nAppropriate|adj|suitable for a specific situation\nApproximate|adj|nearly accurate or close to\nAssemble|v|to gather or put together\nAvoid|v|to stay away from or prevent\nBeneficial|adj|producing good results\nBold|adj|courageous or striking\nBorrow|v|to take temporarily\nBypass|v|to go around or avoid\nCarelessly|adv|without caution\nCatastrophic|adj|disastrous or causing great damage\nCause|n|a reason for an action or event\nCharacterization|n|the way a character is described\nCoincidence|n|a surprising and unexpected event\nCollaboration|n|working together on a task\nCommercialization|n|the process of making something a business\nCommitted|adj|dedicated to a cause or task\nCommon|adj|occurring frequently or shared\nCompetent|adj|having the necessary ability or skill\nComplementary|adj|enhancing or completing another\nComplexity|n|the state of being intricate or complicated\nCompose|v|to create or write\nCompound|v|to intensify or combine\nComprise|v|to consist of or include\nConceptualize|v|to form an idea or concept\nConcerning|adj|causing worry or distress\nCondition|n|the state of something\nConfident|adj|feeling sure or self-assured\nConflated|adj|combined in a misleading way\nConform|v|to comply with rules or expectations\nConsistent|adj|acting in the same way over time\nConstant|adj|occurring continuously\nContradict|v|to be in contrast with\nControversial|adj|causing public disagreement\nCordially|adv|in a warm or friendly manner\nCorrosive|adj|gradually destructive or harmful\nCostly|adj|expensive or requiring sacrifice\nCritical|adj|expressing analysis or judgment\nCriticize|v|to express disapproval\nDeciding|adj|determining or influencing an outcome\nDecisive|adj|conclusive or firm\nDeficient|adj|not enough in degree or amount\nDelegate|v|to assign tasks or authority to others\nDeliberation|n|careful consideration or discussion\nDelicate|adj|fragile or requiring careful handling\nDerived|adj|obtained or developed from a source\nDespise|v|to strongly dislike or look down upon\nDetermine|v|to establish or decide\nDirected|adj|managed or guided\nDisagreement|n|a difference of opinion\nDisastrous|adj|causing great harm or failure\nDisconcerting|adj|causing discomfort or confusion\nDiscord|n|disagreement\nDiscount|v|to disregard or reduce in value\nDiscourage|v|to dissuade or deter\nDiscretion|n|the ability to make responsible choices\nDisengage|v|to separate or withdraw\nDismiss|v|to reject or send away\nDisorienting|adj|causing confusion or loss of direction\nDispute|n|a disagreement or argument\nDistinct|adj|clearly different or separate\nDistract|v|to divert attention\nDistressed|adj|suffering from anxiety or pain\nDiverse|adj|showing variety or differences\nDominance|n|the state of being in control or superior\nDynamic|adj|constantly changing or energetic\nEclipse|v|to overshadow or surpass\nEncompass|v|to include or surround\nEncounter|v|to meet or face unexpectedly\nEncourage|v|to support or inspire\nEnduring|adj|lasting over time\nEvidence|n|information that supports a conclusion\nExactitude|n|the quality of being precise or accurate\nExaggerate|v|to overstate or magnify beyond the truth\nExceed|v|to go beyond a limit\nExpansion|n|the act of increasing in size or scope\nExpensive|adj|costing a lot of money\nExperiment|n|a test to discover something new\nExplicable|adj|able to be explained\nExploit|v|to take advantage of something unfairly\nExtensive|adj|covering a large area or scope\nForetell|v|to predict or anticipate\nFragile|adj|easily broken or delicate\nGenuine|adj|authentic or real\nHabitual|adj|done regularly or repeatedly\nHibernation|n|a state of dormancy or deep sleep\nHighlight|v|to emphasize or make noticeable\nHypothesize|v|to form a theory or assumption\nImaginative|adj|creative and full of new ideas\nImitation|n|a copy or replica of something\nImmune|adj|resistant to disease or harm\nImpending|adj|approaching or about to happen\nImplement|v|to put into effect or execute\nImplication|n|a possible consequence or meaning\nImpractical|adj|not sensible or realistic\nInactive|adj|not engaged in movement or activity\nInadequate|adj|insufficient or lacking\nInconspicuous|adj|not easily seen or noticed\nIndecipherable|adj|impossible to understand or read\nIndicate|v|to point out or show\nIndistinct|adj|not clear or sharply defined\nIndulge|v|to allow oneself to enjoy\nInexpensive|adj|not costly\nInexplicable|adj|unable to be explained\nInfluence|n|the power to affect others\nInfrequent|adj|not occurring often\nInsensible|adj|unaware or indifferent\nInsignificant|adj|too small or unimportant to matter\nInspect|v|to examine closely\nInspirational|adj|providing motivation or encouragement\nIntentional|adj|done on purpose\nInterchangeable|adj|able to be substituted for each other\nInterpret|v|to explain the meaning of something\nIntersect|v|to cross or meet at a point\nIntriguing|adj|arousing curiosity or interest\nInvalidate|v|to make something void or null\nInvent|v|to create something new\nInvestigation|n|systematic inquiry to uncover facts\nInvoluntarily|adv|done without conscious control\nIrrelevant|adj|not related or applicable\nIsolate|v|to separate from others\nLacking|adj|not having enough of something\nLegitimate|adj|lawful or valid\nLocalized|adj|restricted to a particular area\nManageable|adj|able to be controlled or handled\nMandatory|adj|required or obligatory\nMimic|v|to imitate\nMisrepresent|v|to give a false impression\nModerate|adj|not extreme; average\nNeglect|v|to fail to care for properly\nNeutrality|n|the state of not taking sides\nNewfound|adj|recently discovered or developed\nNotional|adj|existing only in theory\nNovel|adj|new or original\nObligate|v|to compel or require\nObservable|adj|able to be seen or noticed\nObservant|adj|quick to notice things\nObstructed|adj|blocked or hindered\nOccupy|v|to take up space or time\nOddity|n|something unusual or strange\nOffhand|adj|done without preparation or thought\nOperative|adj|functioning or having effect\nOrnamental|adj|decorative rather than functional\nOutstrip|v|to surpass or exceed\nOvercome|v|to succeed in dealing with a problem\nOverlook|v|to fail to notice or consider\nOverreact|v|to respond too strongly\nOvertly|adv|openly and clearly\nOverwhelmed|adj|feeling excessive stress or emotion\nPerceive|v|to become aware of something\nPermanent|adj|lasting indefinitely\nPerpetual|adj|continuing forever or indefinitely\nPersistent|adj|continuing despite difficulty\nPopularize|v|to make widely known\nPostulate|v|to assume or propose a theory\nPraise|v|to express approval or admiration\nPredetermined|adj|decided in advance\nPredict|v|to say what will happen in the future\nPremeditated|adj|planned beforehand\nPrescribe|v|to recommend or order a treatment\nPreserve|v|to keep something in its original state\nPresume|v|to assume something to be true\nPrevail|v|to win or be more powerful\nPreventable|adj|able to be avoided\nProbability|n|likelihood of something happening\nProclaim|v|to announce officially\nProduce|v|to create or generate something\nProfusion|n|a large quantity of something\nProminent|adj|important or well-known\nProvoke|v|to stir up or incite\nQuantity|n|an amount or number\nQuestionable|adj|doubtful or uncertain\nRamify|v|to split into two or more branches\nRarely|adv|infrequently or seldom\nRationalize|v|to justify an action with reasoning\nRebellion|n|an act of resistance against authority\nReceptive|adj|open to new ideas\nReciprocate|v|to give in return\nRecognizable|adj|easily identified\nRedefine|v|to change the meaning of something\nRedress|v|to set right or remedy\nReform|v|to improve by making changes\nRefuse|v|to decline or reject\nRegrettable|adj|causing sorrow or disappointment\nRegulate|v|to control or manage\nReject|v|to dismiss or refuse to accept\nRelocate|v|to move to a new place\nRenounce|v|to give up or reject formally\nReplenish|v|to refill or restore\nReplicable|adj|able to be copied or repeated\nRepresentative|n|a person acting on behalf of others\nRepress|v|to suppress or hold back\nReprieve|n|a temporary relief or delay\nRepudiate|v|to reject or disown\nResilient|adj|able to recover quickly\nResolve|v|to find a solution\nResponsive|adj|reacting quickly or positively\nRestore|v|to bring back to original condition\nRestrain|v|to hold back or limit\nRetain|v|to keep or hold onto\nRetaliate|v|to respond to an attack\nRousing|adj|exciting or stirring\nSanction|v|to authorize or approve\nSaturate|v|to soak or fill completely\nSecretive|adj|keeping things hidden\nSensitive|adj|easily affected or aware\nSimulate|v|to imitate or replicate\nSincerity|n|the quality of being genuine\nSophisticated|adj|complex or refined\nSpan|n|the extent or length of something\nSpeculate|v|to guess or theorize\nStrenuously|adv|with great effort\nSturdily|adv|strongly or solidly\nSubstantial|adj|large or important\nSupplement|v|to add to something\nSurpass|v|to exceed or go beyond\nSurrender|v|to give up or yield\nSynchronization|n|the process of coordinating events\nTentative|adj|uncertain or not fully decided\nTheoretical|adj|based on theory rather than practice\nTheory|n|a system of ideas intended to explain something\nThoughtfulness|n|consideration for others\nTranquil|adj|peaceful and calm\nTransform|v|to change in form or appearance\nUncontroversial|adj|not likely to cause disagreement\nUndeniable|adj|cannot be disputed\nUnimportant|adj|not significant\nUnintended|adj|not planned or meant\nUniversal|adj|common to all\nUnmistakable|adj|clearly recognizable\nUnobtrusive|adj|not attracting attention\nUnoriginal|adj|lacking originality\nUnpredictable|adj|difficult to foresee\nValidate|v|to confirm the accuracy of something\nVariable|adj|likely to change\nVeritable|adj|used to emphasize truth\nVital|adj|urgently necessary\nWidespread|adj|found or occurring over a large area\nWithdraw|v|to remove or retreat\nAccede|v|to give in, agree to; to take office\nAcclaim|n|praise\nAcquiesce|v|to give in\nAffable|adj|friendly\nAffected|adj|influenced by something; artificial, trying to impress\nAffluent|adj|wealthy\nAilment|n|illness\nAmenable|adj|cooperative, easily persuaded; receptive\nAnimosity|n|hostility\nAnomalous|adj|not normal, unusual\nAntithesis|n|opposite\nApathetic|adj|lacking interest\nApparatus|n|device, equipment\nArbitrary|adj|random\nArchaic|adj|old or old-fashioned\nAssail|v|to attack\nAssuage|v|to relieve, soothe; to satisfy\nAtrophy|v|to waste away\nAtypical|adj|not normal\nAugment|v|to enlarge, increase\nAuspicious|adj|favorable, promising\nAversion|n|dislike\nBanal|adj|not original, common, boring\nBog|n|marsh, swamp\nBuoyant|adj|cheerful; floating; very active (economy)\nByzantine|adj|excessively complex\nCajole|v|to persuade\nCallous|adj|cruelly insensitive\nCapacity|n|ability\nCatalyst|n|something that triggers an event\nCaustic|adj|bitter and sarcastic; acidic\nCerebral|adj|intellectual\nCharismatic|adj|charming\nCircumscribe|v|to restrict, limit\nCite|v|to quote as evidence; to mention as an example\nCombustible|adj|able to catch fire easily\nCompatible|adj|able to co-exist, well-suited; consistent\nCompile|v|to assemble, collect\nComply|v|to go along with rules\nComprehensive|adj|thorough\nConducive|adj|favorable to, likely to bring about an outcome\nCongenial|adj|pleasant\nConscientious|adj|careful, hardworking\nConstraint|n|restriction, limitation\nConsummate|adj|highly skilled, perfect; (v) to complete\nContemporary|adj|living at the same time; occurring in the present\nContemptuous|adj|scornful, disrespectful\nContingency|n|a possibility; an unforeseen event\nConvoluted|adj|complicated, twisted\nCriterion|n|standard by which things are judged\nCursory|adj|quick, hurried, not thorough\nDeficit|n|lack, shortage\nDefinitive|adj|absolute, authoritative\nDemure|adj|overly modest, shy\nDenounce|v|to declare to be wrong, criticize\nDepose|v|to remove from power; to testify in a legal context\nDeprecate|v|to disapprove of, criticize\nDerivative|adj|not original\nDerogatory|adj|insulting, disrespecting\nDestitute|adj|poor\nDeter|v|to prevent, discourage\nDetrimental|adj|damaging, harmful\nDevoid|adj|lacking\nDiligent|adj|hardworking\nDiplomatic|adj|relating to foreign relations; tactful, polite\nDire|adj|urgent, dreadful\nDiscourse|n|discussion\nDiscredit|v|to harm someone's reputation\nDiscrepancy|n|difference, mismatch\nDiscriminating|adj|selective, having refined taste\nDisseminate|v|to scatter or spread widely\nDomestic|adj|relating to the home or home country\nDominant|adj|most important or powerful\nEclectic|adj|from a variety of sources\nEfface|v|to erase\nEffervesce|v|to bubble, fizz\nEloquence|n|flowing and persuasive speech or writing\nElude|v|to escape from, avoid\nEmbitter|v|to cause someone to feel bitter\nEmpirical|adj|based on observation and experimentation\nEndorse|v|to approve, support\nEnigma|n|mystery\nEquanimity|n|calmness\nEquitable|adj|fair, even-handed\nErroneous|adj|incorrect\nEvince|v|to show clearly\nExacting|adj|demanding, having severe requirements\nExasperate|v|to annoy\nExcise|v|to remove\nExplicit|adj|fully expressed, leaving nothing implied\nFacile|adj|shallow, simplistic; effortless\nFacilitate|v|to help, make easier\nFaction|n|a small group within a larger group\nFallacy|n|mistaken belief, faulty reasoning\nFastidious|adj|careful, painstaking\nFathom|v|to understand; (n) a unit of water depth\nFlag|v|to signal, draw attention to; to become tired or weak\nFlorid|adj|flushed in the face; flowery, elaborate\nFolly|n|foolishness\nFurtive|adj|sneaky\nGeneric|adj|general, not specific\nGerminate|v|to begin or cause to grow\nGlacial|adj|icy; cold, unfriendly; extremely slow\nGravity|n|seriousness\nHail|v|to signal, greet; to praise; (n) pellets of ice\nHarbor|v|to keep in mind; to shelter or hide someone\nHedonist|n|someone driven by pleasure\nHeresy|n|belief that goes against established opinion\nHierarchy|n|ranking, classification\nHospitable|adj|welcoming, friendly\nHypothesis|n|theory, guess\nIconoclast|n|someone who attacks traditional beliefs\nIdeology|n|system of ideas, way of thinking\nIdiosyncrasy|n|unique personal trait\nImpeccable|adj|perfect, flawless\nImpetuous|adj|impulsive, spontaneous\nImpetus|n|motivation\nIncarnate|adj|possessing a concrete, material form; in the flesh\nIncontrovertible|adj|definitive, unable to be denied\nIncorrigible|adj|incapable of being corrected or improved\nIncredulous|adj|disbelieving, skeptical\nIndiscriminate|adj|unselective, random\nIndisposed|adj|ill; unwilling\nInduce|v|to bring about, cause; to conclude by reasoning\nInert|adj|not moving or active\nInherent|adj|innate, inborn, natural\nInnovate|v|to make something new, create\nInsidious|adj|sneaky, stealthy, treacherous\nInsular|adj|island-like; narrow-minded, isolated\nIntegrity|n|honesty, dignity; completeness\nInundate|v|to flood, overwhelm\nIrony|n|difference between what is expected and what happens\nLaborious|adj|involving hard work\nLofty|adj|tall; majestic, noble; arrogant\nLucid|adj|clear, easily understood\nLurid|adj|sensational, shocking\nMalign|v|to criticize, speak ill of; (adj) evil\nMar|v|to hurt someone's appearance\nMeander|v|to wander\nMercenary|adj|motivated by money; (n) hired soldier\nMercurial|adj|unpredictable, inconsistent\nMitigate|v|to make less serious, reduce\nMuted|adj|quiet, soft\nMyopic|adj|nearsighted; unimaginative\nNebulous|adj|vague, cloudy\nNonchalance|n|lack of concern\nNotorious|adj|famous for something bad\nNovelty|n|newness, originality; a trinket or toy\nOdoriferous|adj|having a strong or unpleasant smell\nOpaque|adj|not transparent; hard to understand\nOpportunist|n|a person who takes advantage of opportunities, often unethically\nOrthodox|adj|conservative, traditional\nOversight|n|mistake\nParochial|adj|relating to church; narrow-minded\nParticular|adj|specific, individual; fussy, demanding\nPartisan|n|supporter of a party or cause; one prejudiced toward a cause\nPatronize|v|to support financially; to act superior\nPeremptory|adj|bossy, commanding\nPerennial|adj|long-lasting, continual\nPerfidious|adj|untrustworthy, disloyal\nPerverse|adj|unreasonable; unnatural, abnormal\nPigment|n|substance that gives color\nPlebeian|n|common citizen\nPoignant|adj|emotionally touching\nPrecipitate|v|to cause a sudden outcome\nPrecocious|adj|having early maturity and intelligence\nPresumption|n|assumption, guess; boldness, disrespect\nPretense|n|make-believe, fake; a false claim\nPrevalent|adj|widespread\nProclivity|n|natural tendency\nProcure|v|to get or provide\nProfane|adj|not sacred; showing disrespect for religion\nProhibitive|adj|forbidding or restricting; excessively high in price\nProlific|adj|productive, creative, fertile; plentiful\nProspective|adj|likely or expected to become\nQuagmire|n|complex, difficult situation; bog or swamp\nQualified|adj|competent, able; limited\nQuash|v|to reject; to put down, suppress\nRadical|adj|extreme\nRecourse|n|the act of turning to someone or something for assistance\nRegressive|adj|backward-looking, becoming less advanced\nRejuvenate|v|to make young again\nRemission|n|reduction or decrease, esp. of a debt or symptoms\nRemote|adj|distant, far\nRepugnant|adj|offensive, disgusting\nResign|v|to give in, surrender; to step down\nRhetoric|n|persuasive speech or writing\nSatire|n|sarcastic imitation\nScintillating|adj|lively, effervescent\nScope|n|range; opportunity, possibility\nSensational|adj|amazing, shocking, scandalous\nServile|adj|submissive, overly willing to please\nShopworn|adj|worn out, trite\nSimile|n|comparison\nSolicitous|adj|expressing care or concern, often too much\nSparse|adj|lacking, rare\nSpate|n|outbreak of similar events one after another\nSpurn|v|to reject, turn down\nStagnant|adj|not moving\nStaunch|adj|strong, loyal\nStock|adj|standard, usual, automatic\nStrain|v|to stress, force; to separate solids from liquid\nStupefy|v|to amaze\nSubjugate|v|to conquer, dominate, control\nSubordinate|adj|lower in rank, inferior\nSubservient|adj|obedient, yielding; less important\nSupine|adj|lying on one's back; not resisting\nSustain|v|to strengthen, support; to maintain; to suffer\nSynthesis|n|combination of elements or ideas\nTangent|n|an irrelevant line of thought; a line touching a curve\nTempestuous|adj|stormy\nTenacious|adj|stubborn, determined\nThrive|v|to grow, develop, prosper\nTranscend|v|to go beyond, rise above\nTrite|adj|unoriginal, common\nUnorthodox|adj|not traditional\nUnprecedented|adj|without any previous example\nUsurp|v|to seize power without authority\nVicarious|adj|felt indirectly by imagining others' experiences\nVindicate|v|to clear of blame, prove right\nVirulent|adj|poisonous; bitter, harsh, hostile\nVitiate|v|to spoil, destroy\nVocation|n|career\nVulnerable|adj|susceptible, exposed\nWane|v|to lessen, become weaker\nWary|adj|cautious\nWry|adj|having a clever or grim sense of humor";
const DEFAULT_STATS: Stats = { passed: 0, delayed: 0, failed: 0, totalTime: 0, streak: 0, best: 0, missed: [] };
const parseWords = (source: string): Word[] => source.split('\n').map(line => line.split('|')).filter(parts => parts.length >= 3).map(parts => ({ word: parts[0].trim(), pos: parts[1].trim().replace('.', ''), definition: parts.slice(2).join('|').trim() })).filter(item => item.word && item.definition);
const shuffleWords = <T,>(items: T[]): T[] => { const result = [...items]; for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; } return result; };

export default function SATVocabTrainer({ userId, onBack }: { userId: string; onBack: () => void }) {
  const statsKey = 'isomo-sat-vocab-stats-' + (userId || 'guest');
  const wordsKey = 'isomo-sat-vocab-extra-' + (userId || 'guest');
  const [stats, setStats] = useState<Stats>(() => { try { const saved = JSON.parse(localStorage.getItem(statsKey) || 'null'); return saved ? { ...DEFAULT_STATS, ...saved, missed: Array.isArray(saved.missed) ? saved.missed : [] } : DEFAULT_STATS; } catch { return DEFAULT_STATS; } });
  const [extra, setExtra] = useState<Word[]>(() => { try { const saved = JSON.parse(localStorage.getItem(wordsKey) || '[]'); return Array.isArray(saved) ? saved : []; } catch { return []; } });
  const words = useMemo(() => { const map = new Map<string, Word>(); [...parseWords(RAW), ...extra].forEach(item => map.set(item.word.toLowerCase(), item)); return [...map.values()].sort((a, b) => a.word.localeCompare(b.word)); }, [extra]);
  const [letter, setLetter] = useState('*');
  const [mode, setMode] = useState<'all' | 'missed'>('all');
  const [duration, setDuration] = useState(10);
  const [mixed, setMixed] = useState(false);
  const [round, setRound] = useState<Word[]>([]);
  const [index, setIndex] = useState(0);
  const [current, setCurrent] = useState<Word | null>(null);
  const [choices, setChoices] = useState<Word[]>([]);
  const [phase, setPhase] = useState<'idle' | 'question' | 'feedback' | 'complete'>('idle');
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [feedback, setFeedback] = useState<{ status: 'passed' | 'delayed' | 'failed'; elapsed: number; selected: string | null } | null>(null);
  const [importText, setImportText] = useState('');
  const [importMessage, setImportMessage] = useState('');
  const [view, setView] = useState<'dashboard' | 'dictionary'>('dashboard');
  const [dictionaryQuery, setDictionaryQuery] = useState('');
  const [dictionaryLetter, setDictionaryLetter] = useState('*');
  const startedAt = useRef(0);

  useEffect(() => { try { localStorage.setItem(statsKey, JSON.stringify(stats)); } catch {} }, [stats, statsKey]);
  useEffect(() => { try { localStorage.setItem(wordsKey, JSON.stringify(extra)); } catch {} }, [extra, wordsKey]);

  const showQuestion = useCallback((list: Word[], nextIndex: number) => {
    const word = list[nextIndex];
    if (!word) { setCurrent(null); setPhase('complete'); return; }
    const pool = words.filter(item => item.word.toLowerCase() !== word.word.toLowerCase());
    const distractors = shuffleWords(pool.filter(item => item.pos === word.pos));
    const options = [word, ...distractors.slice(0, 3)];
    if (options.length < 4) options.push(...shuffleWords(pool.filter(item => !options.some(option => option.word === item.word))).slice(0, 4 - options.length));
    setIndex(nextIndex);
    setCurrent(word);
    setChoices(shuffleWords(options).slice(0, 4));
    setFeedback(null);
    setSecondsLeft(duration);
    startedAt.current = Date.now();
    setPhase('question');
  }, [words, duration]);

  const startRound = useCallback(() => {
    let selected = words.filter(item => letter === '*' || item.word[0].toUpperCase() === letter);
    if (mode === 'missed') selected = selected.filter(item => stats.missed.includes(item.word));
    if (mixed) selected = shuffleWords(selected);
    if (!selected.length) { setRound([]); setCurrent(null); setPhase('complete'); return; }
    setRound(selected);
    showQuestion(selected, 0);
  }, [words, letter, mode, stats.missed, mixed, showQuestion]);

  const answer = useCallback((selected: string | null) => {
    if (phase !== 'question' || !current) return;
    const elapsed = Math.min((Date.now() - startedAt.current) / 1000, duration);
    const isCorrect = selected === current.word;
    const status: 'passed' | 'delayed' | 'failed' = isCorrect && elapsed <= duration * 0.7 ? 'passed' : (isCorrect || selected === null) ? 'delayed' : 'failed';
    setStats(previous => {
      const missed = new Set(previous.missed);
      if (status === 'passed') missed.delete(current.word); else missed.add(current.word);
      return {
        ...previous,
        passed: previous.passed + (status === 'passed' ? 1 : 0),
        delayed: previous.delayed + (status === 'delayed' ? 1 : 0),
        failed: previous.failed + (status === 'failed' ? 1 : 0),
        totalTime: previous.totalTime + elapsed,
        streak: status === 'passed' ? previous.streak + 1 : 0,
        best: status === 'passed' ? Math.max(previous.best, previous.streak + 1) : previous.best,
        missed: [...missed]
      };
    });
    setFeedback({ status, elapsed, selected });
    setPhase('feedback');
  }, [phase, current, duration]);

  const nextQuestion = useCallback(() => {
    if (index + 1 >= round.length) { setCurrent(null); setPhase('complete'); return; }
    showQuestion(round, index + 1);
  }, [index, round, showQuestion]);

  useEffect(() => {
    if (phase !== 'question') return;
    const id = window.setInterval(() => {
      const elapsed = (Date.now() - startedAt.current) / 1000;
      setSecondsLeft(Math.max(0, duration - elapsed));
      if (elapsed >= duration) answer(null);
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, duration, answer]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (phase === 'question' && /^[1-4]$/.test(event.key)) answer(choices[Number(event.key) - 1]?.word ?? null);
      if (phase === 'feedback' && event.key === 'Enter') nextQuestion();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, choices, answer, nextQuestion]);

  const importWords = () => {
    const lines = importText.replace(/\t/g, '\n').split('\n').map(line => line.trim()).filter(Boolean);
    const parsed = parseWords(lines.filter(line => line.split('|').length >= 3).join('\n'));
    lines.forEach((line, i) => {
      const match = line.match(/^(v|n|adj|adv)\.\s*(.+)/i);
      if (match && i > 0 && /^[A-Za-z-]+$/.test(lines[i - 1])) parsed.push({ word: lines[i - 1], pos: match[1].toLowerCase(), definition: match[2] });
    });
    const unique = new Map<string, Word>();
    [...extra, ...parsed].forEach(item => unique.set(item.word.toLowerCase(), item));
    setExtra([...unique.values()]);
    setImportMessage(parsed.length + ' word(s) imported. Your list is saved on this device.');
    setImportText('');
  };

  const total = stats.passed + stats.delayed + stats.failed;
  const accuracy = total ? Math.round(stats.passed / total * 100) : 0;
  const letters = [...new Set(words.map(item => item.word[0].toUpperCase()))].sort();
  const progress = duration ? Math.max(0, Math.min(100, secondsLeft / duration * 100)) : 0;

  const dictionaryWords = words.filter(item => (dictionaryLetter === '*' || item.word[0].toUpperCase() === dictionaryLetter) && (!dictionaryQuery.trim() || (item.word + ' ' + item.pos + ' ' + item.definition).toLowerCase().includes(dictionaryQuery.trim().toLowerCase())));
  if (view === 'dictionary') return <div className="page arcade-page"><style>{`
    .sat-vocab{max-width:920px;margin:0 auto;padding:clamp(14px,3vw,26px);border-radius:24px;background:radial-gradient(900px 380px at 85% -10%,#30256c88,transparent),#0b0d17;color:#e8eaf6;border:1px solid #ffffff18;box-shadow:0 20px 55px #080b1855}
    .sat-vocab *{box-sizing:border-box}.sat-vocab button,.sat-vocab input{font:inherit;color:inherit}
    .sv-btn{border:1px solid #ffffff24;background:#1b2038;padding:9px 13px;border-radius:11px;min-height:42px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;font-weight:750}.sv-primary{background:linear-gradient(90deg,#7c5cff,#5b8cff);border:0}
    .sv-muted{color:#aeb4d2;font-size:13px}.sv-title{font-size:clamp(24px,4vw,32px);font-weight:950;background:linear-gradient(90deg,#9b86ff,#42d5ed);background-clip:text;-webkit-background-clip:text;color:transparent}
    .sv-dict-tools{display:flex;gap:9px;flex-wrap:wrap;margin:16px 0}.sv-dict-search{flex:1;min-width:210px;display:flex;align-items:center;gap:9px;background:#141828;border:1px solid #ffffff20;border-radius:12px;padding:0 12px}.sv-dict-search input{width:100%;min-height:46px;background:transparent;border:0;outline:none}.sv-alpha{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 16px}.sv-alpha button{border:1px solid #ffffff20;background:#141828;border-radius:9px;min-width:34px;height:34px;cursor:pointer}.sv-alpha button.active{background:#6954ce;border-color:#a99aff}
    .sv-word-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:9px;max-height:65vh;overflow:auto;padding:2px 5px 2px 2px;overscroll-behavior:contain}.sv-word-card{background:#141828;border:1px solid #ffffff14;border-radius:13px;padding:13px}.sv-word-card h3{margin:0 0 6px;font-size:16px;display:flex;justify-content:space-between;gap:8px}.sv-word-card p{margin:0;line-height:1.5;color:#cbd1e8;font-size:14px}.sv-pos{font-size:10px;letter-spacing:.08em;color:#9aabff;background:#747bff20;border-radius:7px;padding:4px 6px;white-space:nowrap}
    @media(max-width:520px){.sv-word-list{grid-template-columns:1fr;max-height:68vh}}
  `}</style>
  <section className="sat-vocab">
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
      <button className="sv-btn" onClick={()=>setView('dashboard')}><ArrowLeft size={16}/> Dashboard</button>
      <button className="sv-btn sv-primary" onClick={()=>{setView('dashboard');startRound();}}><BookOpen size={15}/> Start practice</button>
    </div>
    <div style={{marginTop:18}}><div className="sv-title">SAT Vocabulary Library</div><p className="sv-muted" style={{margin:'5px 0 0'}}>Study every word and its meaning before you begin a practice round.</p></div>
    <div className="sv-dict-tools">
      <div className="sv-dict-search"><Search size={18}/><input aria-label="Search vocabulary" value={dictionaryQuery} onChange={event=>setDictionaryQuery(event.target.value)} placeholder="Search words or meanings..."/></div>
      <span className="sv-muted" style={{alignSelf:'center'}}>{dictionaryWords.length} of {words.length} words</span>
    </div>
    <div className="sv-alpha"><button className={dictionaryLetter==='*'?'active':''} onClick={()=>setDictionaryLetter('*')}>All</button>{letters.map(letter=><button key={letter} className={dictionaryLetter===letter?'active':''} onClick={()=>setDictionaryLetter(letter)}>{letter}</button>)}</div>
    <div className="sv-word-list" aria-label="Complete SAT vocabulary list">
      {dictionaryWords.map((item,index)=><article className="sv-word-card" key={item.word.toLowerCase()}><h3><span>{index+1}. {item.word}</span><span className="sv-pos">{item.pos.toUpperCase()}</span></h3><p>{item.definition}</p></article>)}
      {!dictionaryWords.length&&<div className="sv-word-card"><p>No words match this search. Try another word or select “All”.</p></div>}
    </div>
    <div style={{display:'flex',justifyContent:'center',marginTop:18}}><button className="sv-btn sv-primary" onClick={()=>{setView('dashboard');startRound();}}><BookOpen size={15}/> I’m ready — start practice</button></div>
  </section></div>;

  return <div className="page arcade-page"><style>{`
    .sat-vocab{max-width:920px;margin:0 auto;padding:clamp(14px,3vw,26px);border-radius:24px;background:radial-gradient(900px 380px at 85% -10%,#30256c88,transparent),#0b0d17;color:#e8eaf6;border:1px solid #ffffff18;box-shadow:0 20px 55px #080b1855}
    .sat-vocab *{box-sizing:border-box}.sat-vocab button,.sat-vocab select,.sat-vocab textarea{font:inherit;color:inherit}
    .sv-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.sv-title{font-size:clamp(24px,4vw,32px);font-weight:950;background:linear-gradient(90deg,#9b86ff,#42d5ed);background-clip:text;-webkit-background-clip:text;color:transparent}.sv-muted{color:#aeb4d2;font-size:13px}
    .sv-btn{border:1px solid #ffffff24;background:#1b2038;padding:9px 13px;border-radius:11px;min-height:42px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;font-weight:750}.sv-primary{background:linear-gradient(90deg,#7c5cff,#5b8cff);border:0}.sv-btn:disabled{opacity:.45;cursor:not-allowed}
    .sv-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:9px;margin:18px 0 12px}.sv-stat{background:#141828;border:1px solid #ffffff12;border-radius:13px;padding:11px;text-align:center}.sv-stat b{display:block;font-size:23px}.sv-stat span{font-size:10px;color:#aeb4d2;letter-spacing:.07em;text-transform:uppercase}.sv-stat.pass b{color:#34d399}.sv-stat.delay b{color:#fbbf24}.sv-stat.fail b{color:#f87171}
    .sv-bar{height:8px;background:#1b2038;border-radius:9px;display:flex;overflow:hidden;margin-bottom:15px}.sv-bar i{height:100%;display:block}
    .sv-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#141828;padding:12px;border-radius:14px;border:1px solid #ffffff12;margin-bottom:14px}.sv-controls select{background:#1b2038;border:1px solid #ffffff22;border-radius:10px;padding:9px;min-height:40px}
    .sv-question{background:#141828;border:1px solid #ffffff14;border-radius:17px;padding:clamp(16px,3vw,22px);min-height:190px}.sv-meta{display:flex;justify-content:space-between;color:#aeb4d2;font-size:13px}.sv-definition{font-size:clamp(19px,3vw,23px);line-height:1.45;margin:16px 0}.sv-timer{height:7px;background:#1b2038;border-radius:9px;overflow:hidden}.sv-timer span{display:block;height:100%;background:linear-gradient(90deg,#34d399,#22d3ee);transition:width .1s linear}.sv-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:14px}.sv-option{background:#1b2038;border:1px solid #ffffff20;border-radius:12px;padding:13px;text-align:left;min-height:52px;cursor:pointer}.sv-option:hover{border-color:#8c78ff}.sv-option:disabled{cursor:default;opacity:1}.sv-option.correct{border-color:#34d399;background:#123b34}.sv-option.wrong{border-color:#f87171;background:#3b2029}.sv-tag{font-size:11px;font-weight:900;letter-spacing:.08em;padding:5px 9px;border-radius:20px;display:inline-block}.sv-pass{color:#34d399;background:#34d39920}.sv-delay{color:#fbbf24;background:#fbbf2420}.sv-fail{color:#f87171;background:#f8717120}
    .sv-details{background:#141828;border:1px solid #ffffff12;border-radius:14px;padding:12px;margin-top:12px}.sv-details summary{cursor:pointer;color:#8ddff0;font-weight:750}.sv-missed{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}.sv-missed span{background:#1b2038;padding:5px 9px;border-radius:18px;font-size:12px}.sv-import{width:100%;min-height:100px;margin:8px 0;background:#1b2038;border:1px solid #ffffff24;border-radius:10px;padding:10px}.sv-feedback{margin-top:14px;padding:13px;border-radius:12px;background:#1b2038;line-height:1.55}.sv-empty{text-align:center;padding:26px 10px}.sv-key{font-size:11px;color:#aeb4d2;margin-top:10px}@media(max-width:560px){.sv-options{grid-template-columns:1fr}.sv-stats{grid-template-columns:repeat(3,minmax(0,1fr))}.sv-stat{padding:8px 4px}.sv-stat b{font-size:19px}}
  `}</style>
  <section className="sat-vocab">
    <div className="sv-head"><button className="sv-btn" onClick={onBack}><ArrowLeft size={16}/> SAT World</button><div><div className="sv-title">SAT Vocabulary Rush</div><div className="sv-muted">Beat the clock · build your streak · strengthen academic vocabulary</div></div><span className="sv-muted">{words.length} words</span></div>
    <div className="sv-stats">
      <div className="sv-stat pass"><b>{stats.passed}</b><span>Passed</span></div><div className="sv-stat delay"><b>{stats.delayed}</b><span>Delayed</span></div><div className="sv-stat fail"><b>{stats.failed}</b><span>Failed</span></div><div className="sv-stat"><b>{accuracy}%</b><span>Accuracy</span></div><div className="sv-stat"><b>{stats.streak}</b><span>Streak · best {stats.best}</span></div><div className="sv-stat"><b>{total ? (stats.totalTime / total).toFixed(1) : '0.0'}s</b><span>Average time</span></div>
    </div>
    <div className="sv-bar"><i style={{width:total ? stats.passed / total * 100 + '%' : '0%',background:'#34d399'}}/><i style={{width:total ? stats.delayed / total * 100 + '%' : '0%',background:'#fbbf24'}}/><i style={{width:total ? stats.failed / total * 100 + '%' : '0%',background:'#f87171'}}/></div>
    <button className="sv-details" onClick={()=>{setView('dictionary');setDictionaryQuery('');setDictionaryLetter('*');}} style={{width:'100%',display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,textAlign:'left',cursor:'pointer',color:'inherit',font:'inherit',padding:15}}>
      <span style={{display:'flex',alignItems:'center',gap:12}}><span style={{width:46,height:46,borderRadius:13,background:'#7762e533',display:'grid',placeItems:'center',color:'#b9aaff'}}><BookOpen size={24}/></span><span><strong style={{display:'block'}}>SAT Vocabulary Library</strong><span className="sv-muted">Browse and study all {words.length} words and definitions before practice</span></span></span><span style={{fontSize:22,color:'#9b86ff'}}>›</span>
    </button>
    <div className="sv-controls">
      <select aria-label="Filter by first letter" value={letter} onChange={event=>setLetter(event.target.value)}><option value="*">A–Z · all letters</option>{letters.map(value=><option key={value} value={value}>{value}</option>)}</select>
      <select aria-label="Practice mode" value={mode} onChange={event=>setMode(event.target.value as 'all'|'missed')}><option value="all">All words</option><option value="missed">Missed & delayed only</option></select>
      <select aria-label="Answer time" value={duration} onChange={event=>setDuration(Number(event.target.value))}><option value={6}>Fast · 6 seconds</option><option value={10}>Normal · 10 seconds</option><option value={20}>Relaxed · 20 seconds</option></select>
      <button className="sv-btn" onClick={()=>setMixed(value=>!value)}><Shuffle size={15}/> Order: {mixed?'Mixed':'A–Z'}</button>
      <button className="sv-btn sv-primary" onClick={startRound}><BookOpen size={15}/> {phase==='question'||phase==='feedback'?'Restart round':'Start practice'}</button>
    </div>
    <div className="sv-question">
      {phase==='idle'&&<div className="sv-empty"><BookOpen size={35}/><h2>Ready to practise?</h2><p className="sv-muted">Choose a letter, practice mode and pace, then start. A fast correct answer passes; a slow correct answer is delayed; a wrong answer is failed.</p><button className="sv-btn sv-primary" onClick={startRound}>Start a round</button></div>}
      {phase==='question'&&current&&<><div className="sv-meta"><span>{current.pos.toUpperCase()} · Question {index+1} of {round.length}</span><span><Clock3 size={13} style={{verticalAlign:'middle'}}/> {Math.max(0,secondsLeft).toFixed(1)}s</span></div><div className="sv-definition">{current.definition}</div><div className="sv-timer"><span style={{width:progress+'%'}}/></div><div className="sv-options">{choices.map((choice,i)=><button key={choice.word} className="sv-option" onClick={()=>answer(choice.word)}><b>{i+1}.</b> {choice.word}</button>)}</div><div className="sv-key">Keyboard: press 1–4 to answer</div></>}
      {phase==='feedback'&&current&&feedback&&<><div className="sv-meta"><span>Answer review</span><span>{feedback.elapsed.toFixed(1)} seconds</span></div><div style={{marginTop:14}}><span className={'sv-tag '+(feedback.status==='passed'?'sv-pass':feedback.status==='delayed'?'sv-delay':'sv-fail')}>{feedback.status.toUpperCase()}</span></div><h2 style={{margin:'12px 0 5px'}}>{current.word} <span className="sv-muted">({current.pos})</span></h2><p style={{margin:'0 0 12px'}}>{current.definition}</p><div className="sv-options">{choices.map((choice,i)=><button key={choice.word} disabled className={'sv-option '+(choice.word===current.word?'correct':choice.word===feedback.selected?'wrong':'')}>{i+1}. {choice.word}</button>)}</div><div className="sv-feedback">{feedback.status==='passed'?'Excellent speed and accuracy.':feedback.status==='delayed'?'Correct, but take a little less time next round.':'Not quite. Study the meaning and try this word again.'}</div><button className="sv-btn sv-primary" style={{marginTop:14}} onClick={nextQuestion}>{index+1>=round.length?'Finish round':'Next word'} <span aria-hidden="true">→</span></button><div className="sv-key">Press Enter for the next word</div></>}
      {phase==='complete'&&<div className="sv-empty"><Trophy size={40} color="#fbbf24"/><h2>{round.length?'Round complete!':'No words in this review yet'}</h2><p className="sv-muted">{round.length?'You completed '+round.length+' vocabulary prompts. Review the words below and start another round.':'Your missed-word list is empty for this filter. Start an all-words round to build your review list.'}</p><button className="sv-btn sv-primary" onClick={startRound}>Start another round</button></div>}
    </div>
    <details className="sv-details"><summary>Words to revisit ({stats.missed.length})</summary><div className="sv-missed">{stats.missed.length?stats.missed.map(word=><span key={word}>{word}</span>):<span>None yet. Keep practising!</span>}</div></details>
    <details className="sv-details"><summary>Add or import vocabulary</summary><p className="sv-muted">Paste lines as <code>word|part of speech|definition</code>, or use a word on one line followed by “v. definition” on the next. Imported words are saved on this device.</p><textarea className="sv-import" value={importText} onChange={event=>setImportText(event.target.value)} placeholder={'Abate|v|to become less intense\nAdept|adj|having knowledge or skill'}/><button className="sv-btn" onClick={importWords}><Upload size={15}/> Import words</button>{importMessage&&<p className="sv-muted">{importMessage}</p>}</details>
    <details className="sv-details"><summary>Reset progress</summary><p className="sv-muted">Clear your vocabulary scores, streak and missed-word list for this account.</p><button className="sv-btn" onClick={()=>setStats(DEFAULT_STATS)}><RotateCcw size={15}/> Clear all stats</button></details>
    <p className="sv-muted" style={{textAlign:'center',marginTop:16}}>Progress is stored locally on this device and is separate for each scholar account.</p>
  </section></div>;
}

```


---

## FILE: `src/SkillCheckpoint.tsx`

```tsx
import { useEffect, useMemo, useState } from 'react';
import { Clock3, ShieldCheck, X } from 'lucide-react';

type Question = { q: string; options: string[]; answer: number };
const banks: Record<string, Question[]> = {
  Reading: [
    { q: 'Which sentence best states a passage’s central idea?', options: ['A minor example from paragraph two', 'The main claim supported throughout the passage', 'A personal reaction unrelated to the text', 'A detail that appears only once'], answer: 1 },
    { q: 'What is the strongest evidence for an inference?', options: ['A guess based on the title', 'A detail directly supporting the conclusion', 'An unrelated statistic', 'A personal opinion'], answer: 1 },
    { q: 'Choose the correct word: The findings were ___ with earlier research.', options: ['consistent', 'consistently', 'consistency', 'consist'], answer: 0 },
    { q: 'In context, “mitigate” most nearly means:', options: ['increase', 'make less severe', 'ignore', 'measure'], answer: 1 },
    { q: 'Which strategy best helps with a C-test gap?', options: ['Guess from the first letter only', 'Use grammar, word form and surrounding meaning', 'Ignore the sentence', 'Choose the longest word'], answer: 1 },
    { q: 'A reliable summary should:', options: ['Add new opinions', 'Include every minor detail', 'Present the central points accurately and concisely', 'Copy one sentence only'], answer: 2 },
    { q: 'Which is the best transition for a contrast?', options: ['Furthermore', 'For example', 'Nevertheless', 'Similarly'], answer: 2 },
    { q: 'When selecting real words, you should:', options: ['Select every unfamiliar-looking string', 'Check spelling and lexical knowledge carefully', 'Choose only short words', 'Ignore word forms'], answer: 1 }
  ],
  Listening: [
    { q: 'When listening to an academic talk, what should notes prioritise?', options: ['Every word verbatim', 'Main claims, reasons, examples and transitions', 'Only the speaker’s accent', 'Unrelated background sounds'], answer: 1 },
    { q: 'Which detail is most important in a conversation summary?', options: ['The speakers’ main purpose and agreed next steps', 'Every hesitation', 'The room description', 'The exact number of pauses'], answer: 0 },
    { q: 'In dictation, which small words are often missed?', options: ['Articles and prepositions', 'Only nouns', 'Only long adjectives', 'Proper names only'], answer: 0 },
    { q: 'If you miss one phrase, the best approach is to:', options: ['Stop listening completely', 'Keep following the speaker for the next idea', 'Invent a sentence', 'Restart the recording without reading context'], answer: 1 },
    { q: 'A speaker says “however”. This usually signals:', options: ['A contrast', 'A repetition', 'A conclusion only', 'A list of names'], answer: 0 },
    { q: 'Which practice builds listening flexibility?', options: ['Listening to one familiar speaker only', 'Using varied accents and natural speaking speeds', 'Avoiding transcripts forever', 'Listening without checking understanding'], answer: 1 },
    { q: 'In a discussion, tone and emphasis can help identify:', options: ['The speaker’s attitude or intention', 'The exact spelling of every word', 'The length of the recording', 'The microphone brand'], answer: 0 },
    { q: 'A good final check of a dictated sentence includes:', options: ['Articles, verb endings, plurals and punctuation', 'Font size only', 'Paragraph colour', 'Word count only'], answer: 0 }
  ],
  Writing: [
    { q: 'A strong opening sentence should:', options: ['Introduce a clear response to the prompt', 'Repeat the prompt without an answer', 'Add unrelated background', 'Present several contradictory claims'], answer: 0 },
    { q: 'Which sentence has correct subject–verb agreement?', options: ['The results shows a trend.', 'The results show a trend.', 'The results showing a trend.', 'The results has show a trend.'], answer: 1 },
    { q: 'The best support for an argument is:', options: ['A relevant reason and specific example', 'A repeated claim', 'An unrelated anecdote', 'A list of difficult words'], answer: 0 },
    { q: 'Which connector indicates cause?', options: ['Although', 'Consequently', 'Because', 'Meanwhile'], answer: 2 },
    { q: 'A coherent paragraph should:', options: ['Develop one controlling idea logically', 'Contain unrelated sentences', 'Avoid transitions', 'Use only short fragments'], answer: 0 },
    { q: 'Which is the most precise academic expression?', options: ['Things got bad', 'The situation deteriorated', 'Stuff was not good', 'It was kind of bad'], answer: 1 },
    { q: 'When revising, you should check:', options: ['Task relevance, organisation, grammar and vocabulary', 'Only the title', 'Only the number of commas', 'Only the final sentence'], answer: 0 },
    { q: 'A conclusion should usually:', options: ['Introduce an unrelated argument', 'Synthesize the response’s main point', 'Copy the first sentence exactly', 'Add unsupported statistics'], answer: 1 }
  ],
  Speaking: [
    { q: 'A clear spoken response usually begins by:', options: ['Answering the prompt directly', 'Apologising repeatedly', 'Listing unrelated facts', 'Waiting silently'], answer: 0 },
    { q: 'If you need time to organise an answer, you should:', options: ['Use a brief natural transition and continue', 'Remain silent for most of the time', 'Repeat one word', 'Change the topic'], answer: 0 },
    { q: 'Which delivery feature improves intelligibility?', options: ['Consistent clarity, appropriate pace and word stress', 'Speaking as quickly as possible', 'Whispering', 'Avoiding pauses completely'], answer: 0 },
    { q: 'A developed opinion response should include:', options: ['A position, reasons and examples', 'Only “yes” or “no”', 'A memorised unrelated story', 'A list of vocabulary'], answer: 0 },
    { q: 'When describing a photograph, focus on:', options: ['Visible people, actions, setting and relationships', 'Imagined events outside the image', 'Only your personal memories', 'Unrelated opinions'], answer: 0 },
    { q: 'Which approach helps maintain fluency?', options: ['Organise ideas into a simple sequence', 'Memorise every sentence word for word', 'Stop after each word', 'Use complex words without knowing them'], answer: 0 },
    { q: 'If you make a small speaking error, you should:', options: ['Correct it briefly if needed and continue', 'Restart the entire answer', 'Stop the recording', 'Repeat the error many times'], answer: 0 },
    { q: 'A strong final sentence should:', options: ['Complete the idea naturally', 'Introduce an unrelated topic', 'Repeat the same phrase several times', 'End mid-sentence'], answer: 0 }
  ]
};

export default function SkillCheckpoint({ area, onPass, onCancel }: { area: string; onPass: () => void; onCancel: () => void }) {
  const questions = useMemo(() => banks[area] || banks.Reading, [area]);
  const [startedAt, setStartedAt] = useState(() => {
    const key = 'isomo_checkpoint_start_' + area;
    const saved = Number(localStorage.getItem(key));
    if (saved && Date.now() - saved < 24 * 60 * 60 * 1000) return saved;
    const next = Date.now();
    localStorage.setItem(key, String(next));
    return next;
  });
  const [answers, setAnswers] = useState<Record<number, number>>(() => {
    try { return JSON.parse(localStorage.getItem('isomo_checkpoint_answers_' + area) || '{}'); } catch { return {}; }
  });
  const [seconds, setSeconds] = useState(1200);
  const [result, setResult] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setSeconds(Math.max(0, 1200 - Math.floor((Date.now() - startedAt) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  useEffect(() => {
    localStorage.setItem('isomo_checkpoint_answers_' + area, JSON.stringify(answers));
  }, [answers, area]);
  const finish = () => {
    if (seconds > 0 || Object.keys(answers).length !== questions.length) return;
    const score = Math.round(questions.reduce((n, q, i) => n + (answers[i] === q.answer ? 1 : 0), 0) / questions.length * 100);
    setResult(score);
    if (score >= 70) {
      localStorage.removeItem('isomo_checkpoint_start_' + area);
      localStorage.removeItem('isomo_checkpoint_answers_' + area);
      onPass();
    }
  };
  const retry = () => {
    const next = Date.now();
    localStorage.setItem('isomo_checkpoint_start_' + area, String(next));
    localStorage.removeItem('isomo_checkpoint_answers_' + area);
    setStartedAt(next); setAnswers({}); setResult(null);
  };
  const clock = String(Math.floor(seconds / 60)).padStart(2,'0') + ':' + String(seconds % 60).padStart(2,'0');
  return <div className="checkpoint-backdrop"><section className="checkpoint-modal" role="dialog" aria-modal="true" aria-label={area + ' skill checkpoint'}>
    <div className="checkpoint-top"><span><ShieldCheck size={17}/> SKILL PROGRESSION CHECKPOINT</span><button className="btn outline" onClick={onCancel} aria-label="Close checkpoint"><X size={16}/></button></div>
    <h2>{area}: 20-minute mastery test</h2>
    <p>Complete all eight questions. The full 20-minute assessment period must elapse before submission. You need at least 70% to unlock your next skill. Your answers are saved on this device while the test is open.</p>
    <div className="checkpoint-clock"><Clock3 size={19}/><strong>{clock}</strong><span>{seconds > 0 ? 'Time remaining' : 'You may submit now'}</span></div>
    {result !== null ? <div className="note-box"><strong>Your score: {result}%</strong><p>{result >= 70 ? 'Checkpoint passed.' : 'You need 70% to move to the next skill.'}</p>{result < 70 && <button className="btn primary" onClick={retry}>Retake 20-minute test</button>}</div> : <>
      <div className="checkpoint-questions">{questions.map((q,i)=><fieldset key={i}><legend>{i+1}. {q.q}</legend>{q.options.map((option,j)=><label key={j}><input type="radio" name={'checkpoint-'+i} checked={answers[i]===j} onChange={()=>setAnswers(p=>({...p,[i]:j}))}/>{option}</label>)}</fieldset>)}</div>
      <div className="checkpoint-actions"><span>{Object.keys(answers).length}/{questions.length} answered</span><button className="btn primary" disabled={seconds > 0 || Object.keys(answers).length !== questions.length} onClick={finish}>Submit checkpoint</button></div>
    </>}
  </section></div>;
}

```


---

## FILE: `src/StudentGrowthDashboard.tsx`

```tsx
import {useEffect,useMemo,useState} from 'react';
import {api} from './lib';
import {Activity,Award,Bell,BookOpen,CalendarCheck,Flame,Plus,Target,Trophy,Trash2} from 'lucide-react';
const skills=[['read-select','Read and Select','Reading'],['fill-blanks','Fill in the Blanks','Reading'],['read-complete','Read and Complete','Reading'],['interactive-reading','Interactive Reading','Reading'],['listen-type','Listen and Type','Listening'],['interactive-listening','Interactive Listening','Listening'],['write-photo','Write About the Photo','Writing'],['interactive-writing','Interactive Writing','Writing'],['speak-photo','Speak About the Photo','Speaking'],['read-speak','Read, Then Speak','Speaking'],['interactive-speaking','Interactive Speaking','Speaking'],['writing-sample','Writing Sample','Writing'],['speaking-sample','Speaking Sample','Speaking']] as const;
const day=()=>new Date().toLocaleDateString('en-CA');
const read=(k:string,d:any)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??d}catch{return d}};
export default function StudentGrowthDashboard({progress,history,user,onPractice}:{progress:Record<string,number>;history:any[];user:any;onPractice:()=>void}){
 const [words,setWords]=useState<any[]>([]),[word,setWord]=useState(''),[meaning,setMeaning]=useState(''),[example,setExample]=useState(''),[daily,setDaily]=useState<Record<string,boolean>>(()=>read('isomo_daily_tasks',{})),[ann,setAnn]=useState<any[]>([]),[msg,setMsg]=useState(''),[reminder,setReminder]=useState(localStorage.getItem('isomo_reminder_time')||'19:00'),[reminders,setReminders]=useState(localStorage.getItem('isomo_reminders_on')==='true'),[review,setReview]=useState(''),[targetScore,setTargetScore]=useState(()=>Number(localStorage.getItem('isomo_target_score')||120));
 useEffect(()=>{let live=true;api.get('/api/vocabulary').then(({data})=>{if(live)setWords(data.words||[])}).catch(()=>setWords(read('isomo_vocabulary_'+user.userId,[])));api.get('/api/announcements').then(({data})=>{if(live)setAnn(data.announcements||[])}).catch(()=>{});return()=>{live=false}},[user?.userId]);
 useEffect(()=>{localStorage.setItem('isomo_daily_tasks',JSON.stringify(daily))},[daily]);
 useEffect(()=>{localStorage.setItem('isomo_vocabulary_'+user.userId,JSON.stringify(words))},[words,user?.userId]);
 const entries=Object.entries(progress).filter(([k,v])=>skills.some(s=>s[0]===k)&&typeof v==='number'),avg=entries.length?Math.round(entries.reduce((n,[,v])=>n+v,0)/entries.length):0,coverage=Math.round(entries.length/skills.length*100),weak=[...skills].sort((a,b)=>(progress[a[0]]??101)-(progress[b[0]]??101))[0],readiness=Math.round(avg*.7+coverage*.3),date=day();
 const tasks=[{id:'weak',title:'Strengthen '+weak[2].toLowerCase(),detail:'Practise '+weak[1]+' — your current priority skill.'},{id:'vocab',title:'Review five vocabulary words',detail:'Revisit due words or add useful expressions.'},{id:'timed',title:'Complete one timed activity',detail:'Build accuracy and confidence under time pressure.'}];
 const done=tasks.filter(t=>daily[date+':'+t.id]).length,due=words.filter(w=>w.dueAt<=Date.now()),week=Object.entries(daily).filter(([k,v])=>v&&k.slice(0,10)>=new Date(Date.now()-6*86400000).toLocaleDateString('en-CA')).length;
 const streak=useMemo(()=>{let n=0,d=new Date();for(let i=0;i<365;i++){let k=d.toLocaleDateString('en-CA');if(tasks.some(t=>daily[k+':'+t.id])){n++;d.setDate(d.getDate()-1)}else break}return n},[daily]);
 const latestScore=history.length?Number(history[0].overall)||0:0,goalProgress=Math.min(100,Math.round(latestScore/targetScore*100));
 const achievements=[{id:'first',title:'First steps',detail:'Complete your first practice',earned:entries.length>0,icon:'🌱'},{id:'balanced',title:'Skill explorer',detail:'Practise all four skill areas',earned:['Reading','Listening','Writing','Speaking'].every(a=>skills.some(s=>s[2]===a&&typeof progress[s[0]]==='number')),icon:'🧭'},{id:'streak',title:'Consistency builder',detail:'Reach a 3-day learning streak',earned:streak>=3,icon:'🔥'},{id:'vocab',title:'Word collector',detail:'Save 10 vocabulary entries',earned:words.length>=10,icon:'📚'},{id:'mastery',title:'Accuracy milestone',detail:'Reach an 80% practice average',earned:avg>=80,icon:'🎯'},{id:'goal',title:'Target reached',detail:'Meet your personal DET practice target',earned:latestScore>=targetScore&&latestScore>0,icon:'🏆'}];
 const trend=[...history].slice(0,8).reverse();
 const save=async(next:any[])=>{setWords(next);try{await api.post('/api/vocabulary',{words:next});setMsg('Vocabulary notebook synced to your account.')}catch{setMsg('Saved on this device; cloud sync is temporarily unavailable.')}};
 const add=()=>{if(!word.trim()||!meaning.trim()){setMsg('Enter both a word and its meaning.');return}save([{id:crypto.randomUUID(),word:word.trim(),meaning:meaning.trim(),example,dueAt:Date.now(),interval:0,addedAt:Date.now()},...words].slice(0,300));setWord('');setMeaning('');setExample('')};
 const reviewWord=(w:any,knew:boolean)=>save(words.map(x=>x.id===w.id?{...x,interval:knew?Math.min(30,(x.interval||0)*2||1):1,dueAt:Date.now()+(knew?Math.min(30,(x.interval||0)*2||1):1)*86400000}:x));
 const enable=async()=>{if(!reminders&&'Notification'in window){let p=await Notification.requestPermission();if(p!=='granted'){setMsg('Allow browser notifications to enable reminders.');return}}if(!('Notification'in window)){setMsg('Notifications are not supported by this browser.');return}let v=!reminders;setReminders(v);localStorage.setItem('isomo_reminders_on',String(v));localStorage.setItem('isomo_reminder_time',reminder);setMsg(v?'Reminder enabled. It is checked when you open the app after your chosen time.':'Reminder disabled.')};
 useEffect(()=>{if(!reminders||Notification.permission!=='granted'||done===tasks.length||localStorage.getItem('isomo_last_reminder_date')===date)return;let [h,m]=reminder.split(':').map(Number),now=new Date();if(now.getHours()>h||(now.getHours()===h&&now.getMinutes()>=m)){new Notification('Time for your ISOMO study session',{body:'Complete one small activity today to keep learning.'});localStorage.setItem('isomo_last_reminder_date',date)}},[reminders,reminder,done,date]);
 return <div className="page"><div className="page-intro"><div className="eyebrow dark">YOUR PERSONAL LEARNING SPACE</div><h1>My learning dashboard.</h1><p>Welcome back, {user?.name||'learner'}. Track progress, plan your next session and build lasting habits.</p></div>{msg&&<div className="notice" style={{position:'static',marginBottom:16}}>{msg}<button onClick={()=>setMsg('')}>×</button></div>}
 <section className="stats-grid"><div className="stat-card"><div className="stat-icon teal"><Activity/></div><div className="stat-label">Practice average</div><div className="stat-value">{avg}<small> / 100</small></div><div className="mini-track"><span style={{width:avg+'%'}}/></div></div><div className="stat-card"><div className="stat-icon gold"><Target/></div><div className="stat-label">Skills practised</div><div className="stat-value">{entries.length}<small> / {skills.length}</small></div><div className="mini-track"><span style={{width:coverage+'%'}}/></div></div><div className="stat-card"><div className="stat-icon purple"><Flame/></div><div className="stat-label">Learning streak</div><div className="stat-value">{streak}<small> days</small></div></div><div className="stat-card"><div className="stat-icon teal"><Trophy/></div><div className="stat-label">Best practice estimate</div><div className="stat-value">{history.length?Math.max(...history.map((x:any)=>Number(x.overall)||0)):'—'}<small> / 160</small></div></div></section>
 <section className="two-col" style={{marginTop:22}}><div className="panel"><div className="eyebrow dark">YOUR PERSONAL SCORE TARGET</div><h3>Work towards your next milestone</h3><label className="profile-field-label" htmlFor="isomo-target-score">Target practice score (DET scale)</label><select id="isomo-target-score" className="teacher-input" value={targetScore} onChange={e=>{const n=Number(e.target.value);setTargetScore(n);localStorage.setItem('isomo_target_score',String(n))}}>{[90,100,110,120,130,140,150,160].map(n=><option key={n} value={n}>{n}</option>)}</select><div className="overall-score"><strong>{latestScore||'—'}</strong><span> / {targetScore}</span></div><div className="mini-track large"><span style={{width:goalProgress+'%'}}/></div><p>{latestScore?`${goalProgress}% of your target reached. ${Math.max(0,targetScore-latestScore)} points to go.`:'Complete a mock practice to see your progress towards this target.'}</p><small>Practice estimates are for learning guidance and are not official DET scores.</small></div><div className="panel"><div className="eyebrow dark">ACHIEVEMENTS</div><h3>Celebrate your learning milestones</h3><div className="achievement-grid">{achievements.map(a=><div className={'achievement-item '+(a.earned?'earned':'locked')} key={a.id}><span>{a.icon}</span><div><strong>{a.title}</strong><small>{a.detail}</small></div><b>{a.earned?'Earned':'Locked'}</b></div>)}</div></div></section>
 <section className="two-col" style={{marginTop:22}}><div className="panel"><div className="eyebrow dark">YOUR DAILY STUDY PLAN</div><h3>{done} of 3 activities completed today</h3><div className="mini-track large"><span style={{width:done/3*100+'%'}}/></div>{tasks.map(t=><label className="skill-row" key={t.id}><div className="skill-meta"><strong>{t.title}</strong><span>{t.detail}</span></div><input type="checkbox" checked={!!daily[date+':'+t.id]} onChange={()=>setDaily(d=>({...d,[date+':'+t.id]:!d[date+':'+t.id]}))}/></label>)}<button className="btn primary" onClick={onPractice}>Start recommended practice</button></div><div className="panel focus-panel"><div className="eyebrow dark">PREPARATION INDICATOR</div><div className="stat-value">{readiness}<small> / 100</small></div><div className="mini-track large"><span style={{width:readiness+'%'}}/></div><h3>{readiness>=80?'Good practice momentum':readiness>=55?'Building your foundation':'Your journey starts here'}</h3><p>Combines average skill-practice score (70%) and coverage of skill types (30%). This is a learning indicator, not an official DET score or prediction.</p><div className="eyebrow dark">WEEKLY CHALLENGE</div><h3>Complete 12 study-plan activities this week</h3><p>{Math.min(week,12)} of 12 activities checked off.</p><div className="mini-track"><span style={{width:Math.min(week,12)/12*100+'%'}}/></div></div></section>
 <section className="two-col" style={{marginTop:22}}><div className="panel"><div className="eyebrow dark">SKILL GROWTH</div><h3>Your practice scores</h3>{skills.map(s=><div className="subscore" key={s[0]}><span>{s[1]}</span><div className="mini-track"><span style={{width:(progress[s[0]]||0)+'%'}}/></div><strong>{progress[s[0]]??'—'}</strong></div>)}</div><div className="panel"><div className="eyebrow dark">RECENT PRACTICE TREND</div><h3>Assessment history</h3>{history.slice(0,5).map((r:any)=><div className="subscore" key={r.id||r.createdAt||r.date}><span>{r.stage||'Practice'} · {new Date(r.date||r.createdAt||Date.now()).toLocaleDateString()}</span><div className="mini-track"><span style={{width:(Number(r.overall)||0)/160*100+'%'}}/></div><strong>{r.overall??'—'}</strong></div>)}{!history.length&&<p>Complete a mock assessment to start tracking results.</p>}</div></section>
 <section className="panel" style={{marginTop:22}}><div className="eyebrow dark">SCORE TREND</div><h3>Your recent practice journey</h3>{trend.length>1?<div className="trend-chart"><svg viewBox="0 0 600 180" role="img" aria-label="Recent practice score trend" preserveAspectRatio="none"><line x1="28" y1="20" x2="28" y2="150"/><line x1="28" y1="150" x2="580" y2="150"/><polyline points={trend.map((r:any,i:number)=>`${28+i*(552/Math.max(1,trend.length-1))},${150-(Math.max(0,Math.min(160,Number(r.overall)||0))/160)*125}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{trend.map((r:any,i:number)=><circle key={r.id||r.createdAt||r.date||i} cx={28+i*(552/Math.max(1,trend.length-1))} cy={150-(Math.max(0,Math.min(160,Number(r.overall)||0))/160)*125} r="5" fill="currentColor"><title>{r.overall}/160 · {new Date(r.date||r.createdAt||Date.now()).toLocaleDateString()}</title></circle>)}</svg><div className="trend-labels">{trend.map((r:any,i:number)=><span key={r.id||r.createdAt||r.date||i}>{new Date(r.date||r.createdAt||Date.now()).toLocaleDateString(undefined,{month:'short',day:'numeric'})}<b>{r.overall}/160</b></span>)}</div></div>:<p>Complete at least two mock practices to see your score trend here.</p>}</section>
 <section className="panel" style={{marginTop:22}}><div className="panel-head"><div><div className="eyebrow dark">VOCABULARY NOTEBOOK</div><h3>Collect words. Remember them.</h3></div><span className="estimate-pill">{due.length} DUE FOR REVIEW</span></div><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:10}}><input className="teacher-input" value={word} onChange={e=>setWord(e.target.value)} placeholder="Word or phrase"/><input className="teacher-input" value={meaning} onChange={e=>setMeaning(e.target.value)} placeholder="Meaning"/><input className="teacher-input" value={example} onChange={e=>setExample(e.target.value)} placeholder="Example sentence (optional)"/></div><button className="btn primary" style={{marginTop:10}} onClick={add}><Plus size={15}/> Add word</button>{words.slice(0,15).map(w=><div className="subscore" key={w.id}><div><strong>{w.word}</strong><p>{w.meaning} {w.example}</p><small>{w.dueAt<=Date.now()?'Ready to review':'Next review '+new Date(w.dueAt).toLocaleDateString()}</small></div>{w.dueAt<=Date.now()&&<><button className="btn outline" onClick={()=>setReview(review===w.id?'':w.id)}>Review</button>{review===w.id&&<><button className="btn outline" onClick={()=>reviewWord(w,false)}>Not yet</button><button className="btn outline" onClick={()=>reviewWord(w,true)}>Remembered</button></>}</>}<button className="btn outline" onClick={()=>save(words.filter(x=>x.id!==w.id))}><Trash2 size={14}/></button></div>)}</section>
 <section className="panel" style={{marginTop:22}}><div className="eyebrow dark">STUDY REMINDERS</div><h3>Build a regular practice habit</h3><label>Reminder time <input className="teacher-input" type="time" value={reminder} onChange={e=>{setReminder(e.target.value);localStorage.setItem('isomo_reminder_time',e.target.value)}}/></label> <button className="btn outline" onClick={enable}><Bell size={15}/>{reminders?'Turn reminders off':'Enable reminders'}</button><small>Reminders are checked when you open ISOMO after the selected time. Your browser must allow notifications; this does not notify you while the app is fully closed.</small></section>
 {ann.length>0&&<section className="panel" style={{marginTop:22}}><div className="eyebrow dark">TEACHER ANNOUNCEMENTS</div><h3>Updates from your teachers</h3>{ann.map(a=><div className="subscore" key={a.id}><div><strong>{a.title}</strong><p>{a.message}</p><small>{new Date(a.createdAt).toLocaleDateString()}</small></div></div>)}</section>}</div>
}
```


---

## FILE: `src/StudySubmission.tsx`

```tsx
import { useEffect, useState } from 'react';
import { Clock3, ImagePlus, Send, CheckCircle2 } from 'lucide-react';
import { api, supabase } from './lib';

type Props = { user:any; cohort:string; resourceTitle:string; resourceUrl:string; onSubmitted?:()=>void };
export default function StudySubmission({user,cohort,resourceTitle,resourceUrl,onSubmitted}:Props){
 const key='isomo_long_video_start_'+(user?.userId||'guest')+'_'+encodeURIComponent(resourceUrl);
 const [startedAt,setStartedAt]=useState<number>(()=>Number(localStorage.getItem(key))||0);
 const [seconds,setSeconds]=useState(()=>startedAt?Math.max(0,2700-Math.floor((Date.now()-startedAt)/1000)):2700);
 const [file,setFile]=useState<File|null>(null);
 const [reflection,setReflection]=useState('');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [done,setDone]=useState(false);
 useEffect(()=>{if(!startedAt)return;const update=()=>setSeconds(Math.max(0,2700-Math.floor((Date.now()-startedAt)/1000)));update();const timer=window.setInterval(update,1000);return()=>window.clearInterval(timer)},[startedAt]);
 const start=()=>{const now=Date.now();localStorage.setItem(key,String(now));setStartedAt(now);setSeconds(2700);setMessage('The 45-minute practice timer has started. Complete your own practice, then upload a screenshot.');};
 const submit=async()=>{
  if(!user||!cohort){setMessage('Sign in and select your cohort before submitting.');return;}
  if(seconds>0){setMessage('Complete the full 45 minutes of independent practice before submitting.');return;}
  if(!file){setMessage('Please attach a screenshot of your completed practice.');return;}
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024){setMessage('Use a JPG, PNG or WebP screenshot up to 10 MB.');return;}
  setBusy(true);setMessage('');
  try{
   const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
   const path=user.userId+'/'+crypto.randomUUID()+'.'+ext;
   const {error:uploadError}=await supabase.storage.from('study-evidence').upload(path,file,{contentType:file.type,upsert:false});
   if(uploadError)throw uploadError;
   await api.post('/api/study-submissions',{cohort,task_type:'long_video_practice',skill:'Integrated DET skills',resource_title:resourceTitle,resource_url:resourceUrl,practice_minutes:45,reflection,screenshot_path:path});
   localStorage.removeItem(key);setDone(true);setFile(null);setReflection('');
   setMessage('Your 45-minute practice evidence has been sent to your teacher dashboard.');
   onSubmitted?.();
  }catch(e:any){setMessage(e?.message||'The submission could not be sent. Please try again.');}
  finally{setBusy(false);}
 };
 const clock=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
 return <section className="panel study-submission-panel">
  <div className="eyebrow dark">45-MINUTE INDEPENDENT PRACTICE</div><h3>Watch, practise, document and submit</h3>
  <p><strong>After watching “{resourceTitle}”, complete 45 minutes of free DET practice.</strong> Work independently on the skills covered by the lesson. Take a screenshot of your completed practice and send it here for your teacher to review.</p>
  {!startedAt||done?<button className="btn primary" onClick={()=>{setDone(false);start()}}><Clock3 size={16}/>{done?'Start another 45-minute practice':'Start 45-minute practice'}</button>:<>
   <div className="study-timer"><Clock3 size={18}/><strong>{clock}</strong><span>{seconds>0?'Time remaining':'Practice period complete — attach your screenshot'}</span></div>
   <label className="profile-field-label">Screenshot of completed practice</label>
   <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setFile(e.target.files?.[0]||null)}/>
   <label className="profile-field-label">What did you practise or learn? (optional)</label>
   <textarea className="teacher-input" rows={3} value={reflection} onChange={e=>setReflection(e.target.value)} placeholder="Briefly describe the exercises you completed..."/>
   <button className="btn primary" disabled={busy||seconds>0||!file} onClick={submit}><Send size={16}/>{busy?'Submitting…':'Send screenshot to teacher dashboard'}</button>
  </>}
  {message&&<div className="note-box">{message}</div>}
  <p className="score-disclaimer"><ImagePlus size={14}/> Your screenshot is stored privately and is visible only to you and authorised teachers. Do not upload sensitive personal information.</p>
 </section>;
}

```


---

## FILE: `src/TeacherDashboard.tsx`

```tsx
import { useEffect, useMemo, useState } from 'react';
import { api } from './lib';
import DocumentManagement from './DocumentManagement';
import { Users, Plus, RefreshCw, Download, ShieldCheck, Activity, Target, BookOpen } from 'lucide-react';

type Props = { user: any; progress: Record<string, number>; onViewAsStudent: () => void };
const ADMIN_EMAIL = 'manasse@icircles.rw';
const cohorts = ['Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS'];
const label = (key: string) => key.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

export default function TeacherDashboard({ user, onViewAsStudent }: Props) {
  const [overview, setOverview] = useState<any>(null);
  const [selected, setSelected] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [accessRequests, setAccessRequests] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [submissionFeedback, setSubmissionFeedback] = useState<Record<string,string>>({});
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [cohort, setCohort] = useState(cohorts[0]);
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [announcementCohort, setAnnouncementCohort] = useState('');
  const [cohortFilter, setCohortFilter] = useState('All cohorts');
  const isAdmin = user?.role === 'admin' || String(user?.email || '').toLowerCase() === ADMIN_EMAIL;
  const isTeacher = isAdmin || user?.role === 'teacher';

  const loadOverview = async () => {
    setBusy(true);
    try { const path = cohortFilter === 'All cohorts' ? '/api/teacher/overview' : '/api/teacher/overview?cohort=' + encodeURIComponent(cohortFilter); const { data } = await api.get(path); setOverview(data); }
    catch { setMessage('Teacher analytics could not be loaded. Confirm that you are signed in with the authorised teacher account.'); }
    finally { setBusy(false); }
  };
  const loadSubmissions = async () => {
    if (cohortFilter === 'All cohorts') { setSubmissions([]); return; }
    try { const { data } = await api.get('/api/study-submissions?cohort=' + encodeURIComponent(cohortFilter)); setSubmissions(data.submissions || []); }
    catch (error:any) { setMessage(error?.message || 'Practice submissions could not be loaded.'); }
  };
  const reviewSubmission = async (submission:any, status:'reviewed'|'needs_revision') => {
    setBusy(true);
    try {
      await api.post('/api/study-submissions/review', { id:submission.id, cohort:cohortFilter, status, teacher_feedback:submissionFeedback[submission.id] || '' });
      setMessage(status === 'reviewed' ? 'Submission marked as reviewed.' : 'Revision requested. The learner will see the review status.');
      await loadSubmissions();
    } catch (error:any) { setMessage(error?.message || 'The submission review could not be saved.'); }
    finally { setBusy(false); }
  };
  const loadAccessRequests = async () => { try { const { data } = await api.get('/api/admin/access-requests'); setAccessRequests(data.requests || []); } catch { setMessage('The access approval list could not be loaded.'); } };
  const reviewAccess = async (userId: string, decision: 'approved'|'rejected') => { setBusy(true); try { await api.post('/api/admin/access-requests', { userId, decision }); setMessage('Access request ' + decision + '.'); await loadAccessRequests(); } catch (error:any) { setMessage(error?.message || 'The access request could not be updated.'); } finally { setBusy(false); } };
  useEffect(() => { if (isTeacher && (isAdmin || cohortFilter !== 'All cohorts')) { loadOverview(); if (cohortFilter !== 'All cohorts') loadSubmissions(); else setSubmissions([]); } else { setOverview(null); setSubmissions([]); } if (isAdmin) loadAccessRequests(); }, [user?.userId, isAdmin, isTeacher, cohortFilter]);

  const assignMaterial = async () => {
    if (!title.trim() || !/^https:\/\//i.test(url.trim())) { setMessage('Enter a material title and a valid HTTPS link.'); return; }
    setBusy(true); setMessage('');
    try {
      await api.post('/api/assignments', { title: title.trim(), url: url.trim(), description: description.trim(), cohort });
      setTitle(''); setUrl(''); setDescription('');
      setMessage('Material assigned to ' + cohort + '. Students in that cohort will see it in their learning library.');
    } catch { setMessage('The material could not be assigned. Check the link and try again.'); }
    finally { setBusy(false); }
  };
  const publishAnnouncement = async () => {
    if (!announcementTitle.trim() || !announcementMessage.trim()) { setMessage('Enter an announcement title and message.'); return; }
    setBusy(true);
    try { await api.post('/api/announcements', { title: announcementTitle.trim(), message: announcementMessage.trim(), cohort: announcementCohort }); setAnnouncementTitle(''); setAnnouncementMessage(''); setMessage('Announcement published successfully.'); }
    catch (error:any) { setMessage(error?.message || 'Announcement could not be published.'); }
    finally { setBusy(false); }
  };
  const downloadPdf = () => {
    if (!overview) return;
    const rows = overview.students.filter((s:any)=>cohortFilter==='All cohorts'||s.cohort===cohortFilter).map((s:any)=>'<tr><td>'+String(s.name||'Student').replace(/[&<>]/g,'')+'</td><td>'+String(s.cohort||'—')+'</td><td>'+s.average+'%</td><td>'+s.practiceCount+'</td><td>'+String(s.growth??'—')+'</td><td>'+String((s.supportNeeds||[]).map((x:any)=>label(x.skill)+' '+x.score+'%').join(', ')||'—')+'</td></tr>').join('');
    const w=window.open('','_blank'); if(!w){setMessage('Allow pop-ups to create the PDF report.');return;}
    w.document.write('<html><head><title>ISOMO cohort report</title><style>body{font:12px Arial;padding:28px;color:#183b3b}h1{color:#087f78}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd8d5;padding:8px;text-align:left}th{background:#e8f3ef}</style></head><body><h1>ISOMO Academy · DET Prep</h1><h2>Student performance report</h2><p>Generated '+new Date().toLocaleString()+' · '+cohortFilter+'</p><table><thead><tr><th>Student</th><th>Cohort</th><th>Average</th><th>Activities</th><th>Growth</th><th>Support needs</th></tr></thead><tbody>'+rows+'</tbody></table><script>window.onload=()=>window.print()<\/script></body></html>'); w.document.close();
  };
  const downloadReport = () => {
    if (!overview) return;
    const rows = [['Student','Cohort','Practice average','Practice activities','Growth','Support needs','Baseline','Midline','Endline']];
    overview.students.filter((s:any)=>cohortFilter==='All cohorts'||s.cohort===cohortFilter).forEach((s: any) => {
      const scores = Object.fromEntries((s.assessments || []).map((a: any) => [a.stage, a.overall]));
      rows.push([s.name, s.cohort || '', s.average, s.practiceCount, s.growth ?? 'Not yet available', (s.supportNeeds || []).map((x: any) => label(x.skill) + ': ' + x.score).join('; '), scores.baseline ?? '', scores.midline ?? '', scores.endline ?? '']);
    });
    const csv = rows.map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
    const objectUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = objectUrl; a.download = 'isomo-student-progress-report.csv'; a.click(); URL.revokeObjectURL(objectUrl);
  };
  const participation = useMemo(() => {
    const activities = overview?.activities || [];
    return (overview?.students || []).filter((s:any)=>cohortFilter==='All cohorts'||s.cohort===cohortFilter).map((s:any)=>{
      const own=activities.filter((a:any)=>a.userId===s.userId || a.user_id===s.userId || (a.name&&a.name===s.name));
      const last=own.reduce((latest:any,a:any)=>!latest||new Date(a.createdAt||a.created_at).getTime()>new Date(latest).getTime()?(a.createdAt||a.created_at):latest,null);
      const activeDays=new Set(own.map((a:any)=>new Date(a.createdAt||a.created_at||Date.now()).toLocaleDateString('en-CA'))).size;
      return {...s,last,activeDays,signals:own.length};
    }).sort((a:any,b:any)=>b.signals-a.signals);
  },[overview,cohortFilter]);
  const downloadParticipation = () => {
    const rows=[['Student','Cohort','Recent activity signals','Distinct active days in loaded activity','Last recorded activity'],...participation.map((s:any)=>[s.name||'Student',s.cohort||'',s.signals,s.activeDays,s.last?new Date(s.last).toLocaleString():'No recent activity'])];
    const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='isomo-class-participation.csv';a.click();URL.revokeObjectURL(url);
  };
  const summary = useMemo(() => {
    const students = overview?.students || [];
    return { students: students.length, active: students.filter((s: any) => s.practiceCount > 0).length, support: students.filter((s: any) => (s.supportNeeds || []).length > 0).length, assessments: overview?.assessments?.length || 0 };
  }, [overview]);

  if (!isTeacher) return <div className="page narrow"><div className="panel teacher-panel"><h2>Teacher access is restricted</h2><p>This management portal is available only to approved ISOMO teachers.</p></div></div>;
  return <div className="page">
    <div className="page-intro"><div className="eyebrow dark">RESTRICTED · TEACHER MANAGEMENT</div><h1>ISOMO management portal.</h1><p>Manage cohorts, monitor student growth, identify support needs and assign learning materials. This account is for teaching and administration—not student tests or lessons.</p><button className="btn primary" onClick={onViewAsStudent}>View as a student <Users size={15}/></button><p className="score-disclaimer">Opens a read-only preview of the learner experience. It does not switch your account role or let you submit student tests.</p></div>
    {isAdmin && <section className="panel access-requests-panel"><div className="section-heading"><div><div className="eyebrow dark">ADMINISTRATOR CONTROL</div><h2>Account approval requests</h2><p>Only your administrator account can approve or reject new logins.</p></div><button className="btn outline" onClick={loadAccessRequests}><RefreshCw size={14}/> Refresh</button></div>{accessRequests.length === 0 ? <p>No account requests yet.</p> : <div className="access-request-list">{accessRequests.map((r:any)=><div className="access-request-row" key={r.user_id}><div><strong>{r.email}</strong><span>{String(r.requested_role).toUpperCase()} · {new Date(r.created_at).toLocaleString()}</span></div><span className={'access-status '+r.status}>{r.status}</span>{r.status === 'pending' && <div className="access-actions"><button className="btn primary" disabled={busy} onClick={()=>reviewAccess(r.user_id,'approved')}>Approve</button><button className="btn outline" disabled={busy} onClick={()=>reviewAccess(r.user_id,'rejected')}>Reject</button></div>}</div>)}</div>}</section>}
    <section className="panel teacher-panel submission-review-panel">
      <div className="panel-head"><div><div className="eyebrow dark">INDIVIDUAL SCHOLAR SUBMISSIONS</div><h3>45-minute practice evidence</h3><p>Submissions are private to the scholar and authorised teachers. Select one cohort to review its learners separately.</p></div><button className="btn outline" onClick={loadSubmissions} disabled={busy || cohortFilter === 'All cohorts'}><RefreshCw size={14}/> Refresh</button></div>
      {cohortFilter === 'All cohorts' ? <p>Select a specific cohort in the cohort filter to view its submissions.</p> : submissions.length ? <div className="submission-review-list">{submissions.map((s:any)=><article className="submission-review-item" key={s.id}>
        <div className="submission-review-heading"><div><strong>{s.student_name || 'Scholar'}</strong><span>{s.cohort} · {s.skill} · {s.practice_minutes} minutes</span></div><span className={'access-status '+(s.status==='reviewed'?'approved':s.status==='needs_revision'?'pending':'')}>{s.status.replace('_',' ')}</span></div>
        <p><strong>Lesson:</strong> {s.resource_title || 'Skill practice'}{s.resource_url ? <> · <a href={s.resource_url} target="_blank" rel="noreferrer">Open lesson</a></> : null}</p>
        {s.reflection && <p>{s.reflection}</p>}
        {s.screenshot_url && <a href={s.screenshot_url} target="_blank" rel="noreferrer" className="submission-evidence-link">View private screenshot evidence ↗</a>}
        <small>Submitted {new Date(s.submitted_at).toLocaleString()}</small>
        <textarea className="teacher-input" rows={2} value={submissionFeedback[s.id] ?? s.teacher_feedback ?? ''} onChange={e=>setSubmissionFeedback(p=>({...p,[s.id]:e.target.value}))} placeholder="Feedback for this scholar (optional)"/>
        <div className="access-actions"><button className="btn primary" disabled={busy} onClick={()=>reviewSubmission(s,'reviewed')}>Mark reviewed</button><button className="btn outline" disabled={busy} onClick={()=>reviewSubmission(s,'needs_revision')}>Request revision</button></div>
      </article>)}</div> : <p>No submissions have been received for {cohortFilter} yet.</p>}
    </section>
    <DocumentManagement />
    <div className="stats-grid">
      <div className="stat-card"><div className="stat-icon teal"><Users/></div><div className="stat-label">Student accounts with records</div><div className="stat-value">{summary.students}</div></div>
      <div className="stat-card"><div className="stat-icon gold"><Activity/></div><div className="stat-label">Recorded app activities</div><div className="stat-value">{overview?.activityCount || 0}</div></div>
      <div className="stat-card"><div className="stat-icon purple"><Target/></div><div className="stat-label">Assessment submissions</div><div className="stat-value">{summary.assessments}</div></div>
    </div>
    {message && <div className="note-box">{message}</div>}
    <div className="panel teacher-panel"><div className="panel-head"><div><div className="eyebrow dark">WHOLE-APP OVERSIGHT</div><h3>Student growth and support tracker</h3></div><div><button className="btn outline" onClick={loadOverview} disabled={busy || (!isAdmin && cohortFilter === 'All cohorts')}><RefreshCw size={14}/> Refresh</button> <select className="teacher-input" value={cohortFilter} onChange={e=>setCohortFilter(e.target.value)}><option>All cohorts</option>{cohorts.map(x=><option key={x}>{x}</option>)}</select> <button className="btn outline" onClick={downloadPdf} disabled={!overview}><Download size={14}/> PDF</button> <button className="btn primary" onClick={downloadReport} disabled={!overview}><Download size={14}/> Excel / CSV</button></div></div>
      <p className="score-disclaimer"><ShieldCheck size={14}/> Teacher-only view. Student records are retrieved through server-side administrator permission checks.</p>
      {!isAdmin && cohortFilter === 'All cohorts' ? <p>Select one cohort in the filter to view its learners separately.</p> : overview?.students?.length ? <div className="class-list">{overview.students.map((s: any) => <div className="class-row" key={s.userId}><div style={{flex:1,minWidth:0}}><strong>{s.name || 'Student'} · {s.cohort || 'Cohort not selected'}</strong><span>Practice average: {s.average}% · Activities: {s.practiceCount} · {s.assessments?.length || 0} milestone tests</span><div className="mini-track"><span style={{width:s.average+'%'}}/></div><div className="support-chips">{(s.supportNeeds || []).length ? s.supportNeeds.map((x: any) => <span key={x.skill}>{label(x.skill)} · {x.score}%</span>) : <span>No low-scoring skill flagged yet</span>}</div></div><div style={{textAlign:'right'}}><strong>{s.growth === null ? '—' : (s.growth > 0 ? '+' : '') + s.growth}</strong><span>Growth pts</span><button className="btn outline" onClick={() => setSelected(selected?.userId === s.userId ? null : s)}>{selected?.userId === s.userId ? 'Close' : 'Details'}</button></div></div>)}</div> : <p>{busy ? 'Loading student records…' : 'No student activity has been recorded yet.'}</p>}
      {selected && <div className="note-box"><strong>{selected.name} · individual support plan</strong><p>Cohort: {selected.cohort || 'Not selected'}</p><p>Skill scores: {Object.entries(selected.skills || {}).map(([k,v]) => label(k)+': '+v+'%').join(' · ') || 'No skill practice scores yet'}</p><p>Priority support: {(selected.supportNeeds || []).map((x: any) => label(x.skill)+' ('+x.score+'%)').join(', ') || 'Continue monitoring progress.'}</p><p>Assessment growth: {selected.assessments?.map((a: any) => a.stage+': '+a.overall+'/160').join(' → ') || 'Complete the baseline assessment first.'}</p><p>Suggested action: assign a focused video or reading, add a guided practice task, then compare the learner's next scored attempt.</p></div>}
    </div>
    <div className="panel teacher-panel"><div className="panel-head"><div><div className="eyebrow dark">LIVE ACTIVITY FEED</div><h3>Recent app activity</h3></div><span className="estimate-pill">{overview?.activities?.length || 0} EVENTS</span></div>{overview?.activities?.length ? <div className="class-list">{overview.activities.slice(0,30).map((a: any) => <div className="class-row" key={a.id}><div><strong>{a.name || 'Student'} · {label(a.activityType)}</strong><span>{label(a.skill || a.details || 'App activity')} {a.score !== null && a.score !== undefined ? '· '+a.score+'%' : ''}</span></div><span>{a.createdAt ? new Date(a.createdAt).toLocaleString() : ''}</span></div>)}</div> : <p>No activity events yet.</p>}</div>
    <div className="panel teacher-panel"><div className="panel-head"><div><div className="eyebrow dark">CLASS PARTICIPATION</div><h3>Recent learning engagement</h3></div><button className="btn outline" onClick={downloadParticipation} disabled={!overview}><Download size={14}/> Export participation CSV</button></div><p className="score-disclaimer">Participation signals are derived from recorded app activity events. This is an engagement view, not a formal attendance register; activity history shown here depends on the records returned by the platform.</p>{participation.length?<div className="class-list">{participation.map((s:any)=><div className="class-row" key={s.userId}><div><strong>{s.name||'Student'} · {s.cohort||'No cohort'}</strong><span>{s.signals} recent activity signals · {s.activeDays} distinct active days in the loaded records</span></div><span>{s.last?new Date(s.last).toLocaleString():'No recent activity'}</span></div>)}</div>:<p>Participation records will appear when students use learning activities.</p>}</div>
    <div className="panel teacher-panel"><div className="panel-head"><div><div className="eyebrow dark">ASSESSMENT REPORTS</div><h3>Baseline · Midline · Endline</h3></div></div>{overview?.assessments?.length ? <div className="class-list">{overview.assessments.slice(0,50).map((a: any) => <div className="class-row" key={a.id}><div><strong>{a.name} · {label(a.stage)}</strong><span>Overall {a.overall}/160 · R {a.reading} · L {a.listening} · W {a.writing} · S {a.speaking}</span><span>{(a.recommendations || []).join(' · ')}</span></div><span>{new Date(a.createdAt).toLocaleDateString()}</span></div>)}</div> : <p>Milestone reports will appear as students complete each assessment.</p>}</div>
    <div className="panel teacher-panel"><div className="eyebrow dark">TEACHING RESOURCES</div><h2><BookOpen size={20}/> Assign additional materials</h2><p>Publish a reading, listening task, video lesson or other HTTPS resource to one cohort. Students see only materials assigned to their selected cohort.</p><div className="teacher-grid"><input className="teacher-input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Material title"/><select className="teacher-input" value={cohort} onChange={e=>setCohort(e.target.value)}>{cohorts.map(x=><option key={x}>{x}</option>)}</select><input className="teacher-input" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https:// resource link"/><input className="teacher-input" value={description} onChange={e=>setDescription(e.target.value)} placeholder="What should students learn or do?"/></div><button className="btn primary" disabled={busy || !title.trim() || !url.trim()} onClick={assignMaterial}><Plus size={15}/> Assign material</button></div>
    {isAdmin && <div className="panel teacher-panel"><div className="eyebrow dark">SCHOOL-WIDE COMMUNICATION</div><h3>Publish a student announcement</h3><p>Share deadlines, study guidance or important updates with all students or a selected cohort.</p><div className="teacher-grid"><input className="teacher-input" value={announcementTitle} onChange={e=>setAnnouncementTitle(e.target.value)} placeholder="Announcement title"/><select className="teacher-input" value={announcementCohort} onChange={e=>setAnnouncementCohort(e.target.value)}><option value="">All cohorts</option>{cohorts.map(x=><option key={x}>{x}</option>)}</select><textarea className="teacher-input" value={announcementMessage} onChange={e=>setAnnouncementMessage(e.target.value)} placeholder="Write your announcement..." rows={3}/></div><button className="btn primary" disabled={busy||!announcementTitle.trim()||!announcementMessage.trim()} onClick={publishAnnouncement}><Plus size={15}/> Publish announcement</button></div>}
  </div>;
}

```


---

## FILE: `src/TetrisGame.tsx`

```tsx
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, Pause, Play, RotateCw, RotateCcw, Check, Undo2, Volume2, VolumeX, Sparkles, Trophy, HelpCircle, X, Palette } from 'lucide-react';

type Cell = string | null;
type Shape = number[][];
type Piece = { id: number; shape: Shape; color: string; type: string };
type Snapshot = { board: Cell[][]; score: number; placed: number; pieces: Piece[]; combo: number };
type Theme = { name:string; bg:string; board:string; cell:string; line:string; accent:string; muted:string; colors:string[] };
const SIZE = 10;
const SHAPES: Record<string, Shape> = {
  I:[[1,1,1,1]], O:[[1,1],[1,1]], T:[[0,1,0],[1,1,1]], S:[[0,1,1],[1,1,0]],
  Z:[[1,1,0],[0,1,1]], J:[[1,0,0],[1,1,1]], L:[[0,0,1],[1,1,1]],
  DOT:[[1]], DUO:[[1,1]], TRIO:[[1,1,1]], V:[[1,0],[1,1]], BIG:[[1,1],[1,1],[1,1]]
};
const THEMES: Theme[] = [
  {name:'Midnight',bg:'#0b1220',board:'#111c30',cell:'#1b2940',line:'#2b3b55',accent:'#7c9cff',muted:'#9eacc2',colors:['#38bdf8','#a78bfa','#4ade80','#fb7185','#facc15','#fb923c','#60a5fa']},
  {name:'Aurora',bg:'#071d24',board:'#0c2930',cell:'#153943',line:'#24505a',accent:'#5eead4',muted:'#9ac7c8',colors:['#2dd4bf','#a3e635','#67e8f9','#c4b5fd','#f0abfc','#bef264','#5eead4']},
  {name:'Sunset',bg:'#281426',board:'#3a1d31',cell:'#4b2940',line:'#70405c',accent:'#fb9a77',muted:'#d6a5b9',colors:['#fb7185','#fda4af','#fdba74','#f9a8d4','#c4b5fd','#facc15','#fb923c']},
  {name:'Classic',bg:'#17202a',board:'#202b36',cell:'#2d3946',line:'#435262',accent:'#f6c85f',muted:'#bdc7d2',colors:['#38bdf8','#facc15','#a78bfa','#4ade80','#fb7185','#60a5fa','#fb923c']}
];
const emptyBoard = (): Cell[][] => Array.from({length:SIZE},()=>Array<Cell>(SIZE).fill(null));
const randomPiece = (id:number, theme:Theme):Piece => {
  const keys=Object.keys(SHAPES), type=keys[Math.floor(Math.random()*keys.length)];
  return {id,type,shape:SHAPES[type],color:theme.colors[Math.floor(Math.random()*theme.colors.length)]};
};
const fits = (board:Cell[][],shape:Shape,x:number,y:number) => shape.every((row,dy)=>row.every((v,dx)=>!v||(x+dx>=0&&x+dx<SIZE&&y+dy>=0&&y+dy<SIZE&&!board[y+dy][x+dx])));
const stat: CSSProperties = {background:'var(--game-card)',border:'1px solid var(--game-line)',borderRadius:14,padding:'10px 14px',minWidth:82,textAlign:'center'};
export default function TetrisGame({userId,onBack,onStudySkill}:{userId:string;onBack:()=>void;onStudySkill:(skill:string)=>void}) {
  const [board,setBoard]=useState<Cell[][]>(emptyBoard);
  const [pieces,setPieces]=useState<Piece[]>(()=>Array.from({length:3},(_,i)=>randomPiece(i,THEMES[0])));
  const [selected,setSelected]=useState<number|null>(null);
  const [score,setScore]=useState(0),[placed,setPlaced]=useState(0),[combo,setCombo]=useState(0);
  const [paused,setPaused]=useState(false),[over,setOver]=useState(false),[help,setHelp]=useState(false);
  const [themeIndex,setThemeIndex]=useState(0),[sound,setSound]=useState(true);
  const [clearing,setClearing]=useState<string[]>([]),[celebrate,setCelebrate]=useState(false);
  const [notice,setNotice]=useState('Choose one of your three pieces and place it anywhere on the board.');
  const [best,setBest]=useState(()=>Number(localStorage.getItem('isomo_tetris_best_'+userId)||0));
  const [preview,setPreview]=useState<{x:number;y:number}|null>(null);
  const history=useRef<Snapshot[]>([]),boardRef=useRef<HTMLDivElement|null>(null),dragRef=useRef<{pointerId:number;index:number;grabX:number;grabY:number}|null>(null),hoverRef=useRef<{x:number;y:number}|null>(null),audioRef=useRef<AudioContext|null>(null),pieceId=useRef(3);
  const theme=THEMES[themeIndex];
  const css={'--game-bg':theme.bg,'--game-board':theme.board,'--game-cell':theme.cell,'--game-line':theme.line,'--game-accent':theme.accent,'--game-muted':theme.muted,'--game-card':themeIndex===2?'#4a2940':themeIndex===1?'#10313a':themeIndex===3?'#263441':'#17243a','--game-text':'#f4f7fb'} as CSSProperties;
  const feedback=useCallback((kind:'place'|'clear'|'error'='place')=>{
    if(typeof navigator!=='undefined'&&'vibrate'in navigator)navigator.vibrate(kind==='clear'?[25,35,55]:kind==='place'?12:30);
    if(!sound)return;
    try{const AC=window.AudioContext||(window as any).webkitAudioContext;if(!AC)return;const ctx=audioRef.current??new AC();audioRef.current=ctx;const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.value=kind==='clear'?kind==='place'?740:520:kind==='place'?520:150;gain.gain.setValueAtTime(.0001,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(kind==='clear'?.075:.045,ctx.currentTime+.012);gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+(kind==='clear'?.28:.12));osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+(kind==='clear'?.3:.14));}catch{}
  },[sound]);
  const updateBest=useCallback((n:number)=>setBest(old=>{const v=Math.max(old,n);localStorage.setItem('isomo_tetris_best_'+userId,String(v));return v;}),[userId]);
  const canPlaceAny=(b:Cell[][],list:Piece[])=>list.some(p=>p.shape.some((row,y)=>row.some((v,x)=>v&&Array.from({length:SIZE},(_,r)=>r).some(r=>Array.from({length:SIZE},(_,c)=>c).some(c=>fits(b,p.shape,c-x,r-y))))));
  const placePiece=useCallback((index:number,x:number,y:number)=>{
    if(paused||over||clearing.length)return;
    const p=pieces[index];if(!p)return;
    if(!fits(board,p.shape,x,y)){feedback('error');setNotice('That space is occupied. Try another position.');return;}
    history.current=[...history.current.slice(-29),{board:board.map(r=>[...r]),score,placed,pieces:pieces.map(v=>({...v})),combo}];
    const merged=board.map(r=>[...r]);
    p.shape.forEach((row,dy)=>row.forEach((v,dx)=>{if(v)merged[y+dy][x+dx]=p.color;}));
    const fullRows=merged.map((r,i)=>r.every(Boolean)?i:-1).filter(i=>i>=0);
    const fullCols=Array.from({length:SIZE},(_,c)=>c).filter(c=>merged.every(r=>r[c]));
    const cleared=new Set<string>();
    fullRows.forEach(r=>Array.from({length:SIZE},(_,c)=>cleared.add(r+','+c)));
    fullCols.forEach(c=>Array.from({length:SIZE},(_,r)=>cleared.add(r+','+c)));
    const lines=fullRows.length+fullCols.length, cellsCleared=cleared.size;
    const nextCombo=lines?combo+1:0, gained=p.shape.flat().filter(Boolean).length*5+(lines?lines*100+Math.max(0,lines-1)*50+(combo?combo*40:0):0);
    const nextScore=score+gained,nextPlaced=placed+1;
    const remaining=pieces.filter((_,i)=>i!==index);
    let nextPieces=remaining;
    if(remaining.length===0)nextPieces=Array.from({length:3},()=>randomPiece(pieceId.current++,theme));
    setScore(nextScore);setPlaced(nextPlaced);setCombo(nextCombo);setSelected(null);setPreview(null);updateBest(nextScore);
    if(lines){
      setClearing([...cleared]);setCelebrate(true);setThemeIndex(v=>(v+1)%THEMES.length);feedback('clear');
      setNotice('Amazing! '+lines+' line'+(lines>1?'s':'')+' cleared together'+(nextCombo>1?' · '+nextCombo+'× combo':'')+'!');
      window.setTimeout(()=>{
        const clean=merged.map((row,r)=>row.map((cell,c)=>cleared.has(r+','+c)?null:cell));
        const recolored=clean.map((row,r)=>row.map((cell,c)=>cell?THEMES[(themeIndex+1)%THEMES.length].colors[(r*3+c+nextPlaced)%THEMES[(themeIndex+1)%THEMES.length].colors.length]:null));
        setBoard(recolored);setClearing([]);setCelebrate(false);
        if(!canPlaceAny(recolored,nextPieces)){setOver(true);setNotice('No more pieces fit. Excellent build!');}
      },360);
    }else{
      setBoard(merged);feedback('place');setNotice('Nice placement. Complete a full row or column to clear it.');
      if(!canPlaceAny(merged,nextPieces)){setOver(true);setNotice('No more pieces fit. Excellent build!');}
    }
    setPieces(nextPieces);
  },[paused,over,clearing.length,pieces,board,score,placed,combo,feedback,updateBest,theme,themeIndex]);
  const reset=()=>{history.current=[];pieceId.current=3;setBoard(emptyBoard());setPieces(Array.from({length:3},(_,i)=>randomPiece(i,theme)));setScore(0);setPlaced(0);setCombo(0);setSelected(null);setOver(false);setPaused(false);setClearing([]);setCelebrate(false);setNotice('New board ready. Choose any of your three pieces.');};
  const undo=()=>{if(paused||over||clearing.length||!history.current.length)return;const prev=history.current.pop()!;setBoard(prev.board);setScore(prev.score);setPlaced(prev.placed);setPieces(prev.pieces);setCombo(prev.combo);setOver(false);setSelected(null);setNotice('Last move undone.');feedback('place');};
  const rotateSelected=()=>{if(selected===null||paused||over)return;const p=pieces[selected];if(!p)return;const rotated=p.shape[0].map((_,i)=>p.shape.map(row=>row[i]).reverse());setPieces(list=>list.map((v,i)=>i===selected?{...v,shape:rotated}:v));setNotice('Piece rotated. Place it wherever it fits.');};
  const targetFromPointer=(clientX:number,clientY:number,grabX:number,grabY:number)=>{
    const el=boardRef.current;if(!el)return null;const rect=el.getBoundingClientRect(),cellW=(rect.width-14-((SIZE-1)*3))/SIZE,cellH=(rect.height-14-((SIZE-1)*3))/SIZE;
    const x=Math.floor((clientX-rect.left-7)/ (cellW+3))-grabX,y=Math.floor((clientY-rect.top-7)/(cellH+3))-grabY;
    return {x,y};
  };
  const onPieceDown=(e:ReactPointerEvent<HTMLDivElement>,index:number,dx:number,dy:number)=>{
    if(paused||over||clearing.length)return;e.preventDefault();setSelected(index);dragRef.current={pointerId:e.pointerId,index,grabX:dx,grabY:dy};hoverRef.current=null;e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPieceMove=(e:ReactPointerEvent<HTMLDivElement>)=>{const d=dragRef.current;if(!d||d.pointerId!==e.pointerId)return;e.preventDefault();const pos=targetFromPointer(e.clientX,e.clientY,d.grabX,d.grabY);if(pos){hoverRef.current=pos;setPreview(pos);}};
  const onPieceUp=(e:ReactPointerEvent<HTMLDivElement>)=>{const d=dragRef.current;if(!d||d.pointerId!==e.pointerId)return;dragRef.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);const pos=hoverRef.current;hoverRef.current=null;setPreview(null);if(pos)placePiece(d.index,pos.x,pos.y);};
  const onPieceCancel=(e:ReactPointerEvent<HTMLDivElement>)=>{if(dragRef.current?.pointerId===e.pointerId){dragRef.current=null;hoverRef.current=null;setPreview(null);setNotice('Move cancelled. Your piece is still available.');}};
  const onBoardTap=(e:ReactPointerEvent<HTMLDivElement>)=>{if(selected===null||paused||over||clearing.length)return;const p=pieces[selected];if(!p)return;const pos=targetFromPointer(e.clientX,e.clientY,0,0);if(pos)placePiece(selected,pos.x,pos.y);};
  const display=useMemo(()=>{const grid=board.map(r=>[...r]);if(preview&&selected!==null&&pieces[selected]){const p=pieces[selected];p.shape.forEach((row,dy)=>row.forEach((v,dx)=>{if(v&&preview.y+dy>=0&&preview.y+dy<SIZE&&preview.x+dx>=0&&preview.x+dx<SIZE&&grid[preview.y+dy][preview.x+dx]===null)grid[preview.y+dy][preview.x+dx]='preview';}));}return grid;},[board,preview,selected,pieces]);
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setPaused(v=>!v);if(e.key==='z'||e.key==='Z')undo();if((e.key==='r'||e.key==='R')&&selected!==null)rotateSelected();};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);});
  return <div className="page arcade-page" style={css}>
    <style>{`
      .isomo-game{max-width:980px;margin:0 auto;color:var(--game-text);background:linear-gradient(145deg,var(--game-bg),color-mix(in srgb,var(--game-bg),var(--game-accent) 15%));border:1px solid var(--game-line);border-radius:24px;padding:clamp(14px,3vw,26px);box-shadow:0 22px 65px #0002;transition:background .35s ease}
      .isomo-game button:focus-visible{outline:3px solid var(--game-accent);outline-offset:3px}.isomo-game button:active{transform:scale(.97)}
      .isomo-game .game-board{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:3px;width:min(88vw,430px);aspect-ratio:1;background:var(--game-board);padding:7px;border:1px solid var(--game-line);border-radius:17px;box-shadow:0 15px 40px #0005;touch-action:pan-y;user-select:none;-webkit-user-select:none}
      .isomo-game .game-cell{min-width:0;min-height:0;border-radius:4px;transition:background .2s ease,box-shadow .2s ease,transform .2s ease}.isomo-game .game-cell.preview{background:#ffffff75!important;border:1px dashed #fff!important;box-shadow:0 0 12px #fff8}
      .isomo-game .game-cell.clearing{animation:blast .36s ease both}
      @keyframes blast{0%{transform:scale(1);filter:brightness(1)}45%{transform:scale(.82);filter:brightness(2.3)}100%{transform:scale(.2);opacity:0}}
      .isomo-game .piece-tray{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:16px}
      .isomo-game .piece-card{min-height:106px;border:1px solid var(--game-line);background:var(--game-card);border-radius:16px;padding:10px;display:grid;place-items:center;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;transition:transform .16s,border-color .16s,background .3s}
      .isomo-game .piece-card.selected{border:2px solid var(--game-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--game-accent),transparent 75%);transform:translateY(-3px)}
      .isomo-game .piece-card:active{cursor:grabbing}.isomo-game .piece-cell{width:clamp(15px,4vw,23px);aspect-ratio:1;border-radius:5px;box-shadow:inset 0 0 5px #ffffff55}
      .isomo-game .game-card{background:var(--game-card);border:1px solid var(--game-line);border-radius:16px;padding:14px}
      .isomo-game .game-btn{border:1px solid var(--game-line);border-radius:13px;background:var(--game-card);color:var(--game-text);padding:11px 13px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:7px;font-weight:750;cursor:pointer}
      .isomo-game .game-primary{background:var(--game-accent);color:#07111e;border-color:transparent}.isomo-game .game-muted{color:var(--game-muted)}
      .isomo-game select{background:var(--game-card);color:var(--game-text);border:1px solid var(--game-line);border-radius:11px;padding:9px}
      .isomo-game .celebrate{animation:celebrate .55s ease}@keyframes celebrate{0%{filter:brightness(1)}35%{filter:brightness(1.7) saturate(1.5)}100%{filter:brightness(1)}}
      @media(max-width:620px){.isomo-game .game-layout{gap:14px!important}.isomo-game .game-side{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}.isomo-game .piece-tray{gap:7px}.isomo-game .piece-card{min-height:90px;padding:6px}}
      @media(prefers-reduced-motion:reduce){.isomo-game *, .isomo-game *:before{animation:none!important;transition:none!important}}
    `}</style>
    <div className="arcade-top" style={{marginBottom:16}}><button className="btn outline" onClick={onBack}><ArrowLeft size={16}/> Back</button><div><span>ISOMO ACADEMY · ARCADE</span><h1>ISOMO BLOCK BLAST</h1><p>Fit pieces, clear rows and columns, build combos.</p></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><span style={stat}>🏆 Best<br/><b>{best}</b></span><span style={stat}>⭐ Score<br/><b>{score}</b></span></div></div>
    <section className={'isomo-game '+(celebrate?'celebrate':'')}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',marginBottom:16}}>
        <div><div style={{fontSize:12,fontWeight:850,letterSpacing:1.3,color:'var(--game-accent)'}}>BLOCK PUZZLE · {placed} PIECES PLACED</div><h2 style={{fontSize:'clamp(19px,3vw,25px)',margin:'5px 0'}}>Clear the board. Chase a combo!</h2><p className="game-muted" style={{margin:0,fontSize:13}}>Place pieces anywhere they fit. Complete rows and columns to blast them away.</p></div>
        <div style={{display:'flex',gap:7,flexWrap:'wrap',alignItems:'center'}}><label className="game-muted" htmlFor="game-theme"><Palette size={16}/><span className="sr-only">Theme</span></label><select id="game-theme" value={themeIndex} onChange={e=>setThemeIndex(Number(e.target.value))} aria-label="Choose game theme">{THEMES.map((t,i)=><option value={i} key={t.name}>{t.name}</option>)}</select><button className="game-btn" onClick={()=>setSound(v=>!v)} aria-label={sound?'Mute game sounds':'Enable game sounds'}>{sound?<Volume2 size={17}/>:<VolumeX size={17}/>}</button><button className="game-btn" onClick={()=>setHelp(true)} aria-label="How to play"><HelpCircle size={17}/></button></div>
      </div>
      <div className="game-layout" style={{display:'flex',justifyContent:'center',alignItems:'flex-start',gap:22,flexWrap:'wrap'}}>
        <div style={{position:'relative'}}>
          <div ref={boardRef} onPointerDown={onBoardTap} role="grid" aria-label="10 by 10 block puzzle board. Select a piece then tap a position, or drag a piece from the tray." className="game-board">
            {display.flatMap((row,y)=>row.map((cell,x)=><div role="gridcell" aria-label={cell&&cell!=='preview'?'Occupied block':'Empty cell'} key={y+'-'+x} className={'game-cell '+(cell==='preview'?'preview':'')+' '+(clearing.includes(y+','+x)?'clearing':'')} style={{background:cell==='preview'?'#ffffff75':cell||'var(--game-cell)',border:cell?'1px solid #ffffff65':'1px solid var(--game-line)',boxShadow:cell&&cell!=='preview'?'inset 0 0 9px #ffffff35':'none'}}/>))}
          </div>
          {(paused||over)&&<div style={{position:'absolute',inset:0,display:'grid',placeContent:'center',textAlign:'center',background:'#07101deF',color:'white',borderRadius:17,padding:20,zIndex:2}}><Sparkles size={28} style={{margin:'0 auto 8px',color:'var(--game-accent)'}}/><h2 style={{margin:'0 0 8px'}}>{over?'Board complete!':'Game paused'}</h2><p>{over?'You placed '+placed+' pieces and scored '+score+'.':'Your board is safe. Resume whenever you are ready.'}</p><button className="game-btn game-primary" onClick={over?reset:()=>setPaused(false)}>{over?'Play again':'Resume'}</button></div>}
          <div className="piece-tray">{pieces.map((p,index)=><div key={p.id} className={'piece-card '+(selected===index?'selected':'')} onClick={()=>setSelected(index)} onPointerDown={e=>{const hit=(e.target as HTMLElement).closest('[data-piece-cell]') as HTMLElement|null;const dx=hit?Number(hit.dataset.x):Math.floor(p.shape[0].length/2);const dy=hit?Number(hit.dataset.y):Math.floor(p.shape.length/2);onPieceDown(e,index,dx,dy);}} onPointerMove={onPieceMove} onPointerUp={onPieceUp} onPointerCancel={onPieceCancel} aria-label={'Select or drag piece '+(index+1)}>{p.shape.map((row,r)=><div key={r} style={{display:'flex',gap:3,justifyContent:'center'}}>{row.map((v,c)=><span key={c} data-piece-cell data-x={c} data-y={r} className="piece-cell" style={{background:v?p.color:'transparent',boxShadow:v?'inset 0 0 5px #ffffff55':'none'}}/>)}</div>)}</div>)}</div>
          <p className="game-muted" style={{textAlign:'center',fontSize:12,margin:'8px 0 0'}}>Drag a piece onto the board, or tap a piece then tap its starting cell.</p>
        </div>
        <div className="game-side" style={{display:'grid',gap:10,minWidth:145,maxWidth:190}}>
          <div className="game-card"><div className="game-muted" style={{fontSize:12}}>SCORE</div><div style={{fontSize:27,fontWeight:900}}>{score}</div></div>
          <div className="game-card"><div className="game-muted" style={{fontSize:12}}>BEST SCORE</div><div style={{fontSize:25,fontWeight:900}}>{best}</div></div>
          <div className="game-card"><div className="game-muted" style={{fontSize:12}}>COMBO</div><div style={{fontSize:25,fontWeight:900,color:'var(--game-accent)'}}>{combo?combo+'×':'—'}</div></div>
          <button className="game-btn" onClick={()=>setPaused(v=>!v)}>{paused?<Play size={17}/>:<Pause size={17}/>} {paused?'Resume':'Pause'}</button>
          <button className="game-btn" onClick={rotateSelected} disabled={selected===null} style={{opacity:selected===null ? 0.45 : 1}}><RotateCw size={17}/> Rotate</button>
          <button className="game-btn" onClick={undo} disabled={!history.current.length||paused||over||!!clearing.length} style={{opacity:history.current.length&&!paused&&!over&&!clearing.length?1:.45}}><Undo2 size={17}/> Undo</button>
          <button className="game-btn" onClick={reset}><RotateCcw size={17}/> New game</button>
        </div>
      </div>
      <div aria-live="polite" className="game-muted" style={{textAlign:'center',fontSize:13,minHeight:22,marginTop:14}}>{notice}</div>
      <div style={{display:'flex',gap:8,justifyContent:'center',flexWrap:'wrap',marginTop:10}}><button className="btn outline" onClick={()=>onStudySkill('Vocabulary')}>Practise vocabulary</button><button className="btn outline" onClick={()=>{setOver(true);updateBest(score);setNotice('Game finished. Great work!');}}>Finish game</button></div>
      <p className="game-muted" style={{fontSize:12,textAlign:'center',margin:'14px 0 0'}}>Tip: plan ahead. Clearing several rows or columns in one move earns a bigger score and combo.</p>
    </section>
    {help&&<div role="dialog" aria-modal="true" aria-labelledby="game-help-title" style={{position:'fixed',inset:0,zIndex:1000,background:'#020817bb',display:'grid',placeItems:'center',padding:18}} onPointerDown={e=>{if(e.target===e.currentTarget)setHelp(false);}}><div style={{background:'var(--surface,#fff)',color:'var(--text,#172b3a)',borderRadius:20,padding:22,maxWidth:440,width:'100%',boxShadow:'0 24px 80px #0006'}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><h2 id="game-help-title" style={{margin:0}}>How to play</h2><button className="game-btn" onClick={()=>setHelp(false)} aria-label="Close help"><X size={18}/></button></div><ul style={{lineHeight:1.8,paddingLeft:20}}><li>You get three different pieces at a time. Drag any piece onto an empty area.</li><li>You can also tap a piece, then tap the board where its top-left corner should go.</li><li>Fill an entire horizontal row or vertical column to clear it.</li><li>Rows and columns completed by the same move clear together for a bigger score.</li><li>Every clear triggers a bright color burst and changes the board theme. Consecutive clears build combos.</li><li>Rotate a selected piece, undo a move, or change the theme whenever you like.</li></ul><button className="game-btn game-primary" style={{width:'100%'}} onClick={()=>setHelp(false)}>Let’s play</button></div></div>}
  </div>;
}

```


---

## FILE: `src/WaterSort.tsx`

```tsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, RotateCcw, Undo2, Lightbulb, Volume2, VolumeX, Pause, Play, HelpCircle, X } from 'lucide-react';
type Tubes=string[][];
const CAP=4, COLORS=['#ff5c7a','#35b8ef','#ffc83d','#9874ed','#43c98a','#ff914d','#e96acb','#9bcf39','#4778ed','#ef795f','#26c6b8','#b77a48'];
const NAMES=['Rose','Sky','Sunshine','Violet','Mint','Peach','Orchid','Lime','Blue','Coral','Turquoise','Caramel'];
const colourCount=(level:number)=>Math.min(COLORS.length,5+Math.floor((level-1)/2));
const copy=(t:Tubes):Tubes=>t.map(x=>[...x]);
const run=(x:string[])=>{let n=1;for(let i=x.length-2;i>=0&&x[i]===x[x.length-1];i--)n++;return x.length?n:0;};
const valid=(t:Tubes,a:number,b:number)=>a!==b&&t[a].length>0&&t[b].length<CAP&&(!t[b].length||t[a][t[a].length-1]===t[b][t[b].length-1]);
const complete=(t:Tubes)=>t.every(x=>!x.length||(x.length===CAP&&x.every(v=>v===x[0])));
function puzzle(level:number){
 const count=colourCount(level);
 const t:Tubes=Array.from({length:count+2},(_,i)=>i<count?Array(CAP).fill(COLORS[i]):[]);
 // Scramble a solved board only with moves whose exact reverse remains legal.
 // This guarantees that every generated board has a known solution.
 const target=22+level*8;
 let lastFrom=-1,made=0,attempts=0;
 while(made<target&&attempts<target*30){
  attempts++;
  const options:{a:number;b:number;max:number}[]=[];
  for(let a=0;a<t.length;a++){
   const length=run(t[a]);
   const reversibleMax=length===t[a].length?length:length-1;
   if(reversibleMax<1)continue;
   for(let b=0;b<t.length;b++){
    if(!valid(t,a,b)||b===lastFrom)continue;
    const max=Math.min(reversibleMax,3,CAP-t[b].length);
    if(max>0)options.push({a,b,max});
   }
  }
  if(!options.length)break;
  const move=options[Math.floor(Math.random()*options.length)];
  const n=1+Math.floor(Math.random()*move.max);
  const colour=t[move.a][t[move.a].length-1];
  for(let k=0;k<n;k++)t[move.a].pop();
  for(let k=0;k<n;k++)t[move.b].push(colour);
  lastFrom=move.a;
  made++;
 }
 return t;
}
export default function WaterSort({onBack}:{onBack:()=>void}){
 const [level,setLevel]=useState(1),[tubes,setTubes]=useState<Tubes>(()=>puzzle(1)),[selected,setSelected]=useState<number|null>(null),[moves,setMoves]=useState(0),[history,setHistory]=useState<Tubes[]>([]),[paused,setPaused]=useState(false),[won,setWon]=useState(false),[help,setHelp]=useState(false),[sound,setSound]=useState(true),[hint,setHint]=useState<[number,number]|null>(null),[pouring,setPouring]=useState<number|null>(null);
 const names=useMemo(()=>new Map(COLORS.map((c,i)=>[c,NAMES[i]])),[]);
 const play=useCallback((ok=true)=>{if(ok&&typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(16);if(!sound)return;try{const C=window.AudioContext||(window as any).webkitAudioContext,ctx=new C(),o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=ok?620:260;g.gain.setValueAtTime(.0001,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.04,ctx.currentTime+.015);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.16);o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+.17);o.onended=()=>ctx.close();}catch{}},[sound]);
 const pour=useCallback((a:number,b:number)=>{if(!valid(tubes,a,b))return false;const t=copy(tubes),n=Math.min(run(t[a]),CAP-t[b].length),c=t[a][t[a].length-1];for(let i=0;i<n;i++)t[a].pop();for(let i=0;i<n;i++)t[b].push(c);setHistory(h=>[...h.slice(-39),copy(tubes)]);setTubes(t);setMoves(m=>m+1);setSelected(null);setHint(null);setPouring(b);window.setTimeout(()=>setPouring(null),350);play();return true;},[tubes,play]);
 const tap=(i:number)=>{if(paused||won)return;if(selected===null){if(tubes[i].length)setSelected(i);return;}if(selected===i){setSelected(null);return;}if(!pour(selected,i)){if(tubes[i].length)setSelected(i);else{setSelected(null);play(false);}}};
 const restart=()=>{setTubes(puzzle(level));setMoves(0);setHistory([]);setSelected(null);setHint(null);setPaused(false);setWon(false);};
 const undo=()=>{if(!history.length||paused||won)return;setTubes(copy(history[history.length-1]));setHistory(h=>h.slice(0,-1));setMoves(m=>Math.max(0,m-1));setSelected(null);setHint(null);};
 const showHint=()=>{for(let a=0;a<tubes.length;a++)for(let b=0;b<tubes.length;b++)if(valid(tubes,a,b)){setHint([a,b]);setSelected(a);return;}};
 useEffect(()=>{if(complete(tubes)&&!won){setWon(true);setSelected(null);play();}},[tubes,won,play]);
 const next=()=>{const l=level+1;setLevel(l);setTubes(puzzle(l));setMoves(0);setHistory([]);setSelected(null);setHint(null);setWon(false);};
 const count=colourCount(level);
 return <div className="page arcade-page"><style>{`
 .water-game{max-width:980px;margin:auto;padding:clamp(14px,3vw,26px);border-radius:28px;color:#26364b;background:linear-gradient(145deg,#f5fbff,#e8f4fa 55%,#f7faff);border:1px solid #d5e6ef;box-shadow:0 24px 65px #193c5520}
 .water-game button{font:inherit}.water-game button:focus-visible{outline:3px solid #ffe58b;outline-offset:4px}
 .water-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.water-title{font-size:clamp(23px,5vw,36px);font-weight:1000;text-align:center;text-shadow:0 3px #145078,0 7px 18px #06172a}.water-sub{text-align:center;font-size:11px;letter-spacing:2.4px;color:#bcecff;font-weight:850}
 .water-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin:19px 0}.water-stat{border:1px solid #5797b8;background:linear-gradient(#235879,#173d5b);border-radius:15px;text-align:center;padding:10px}.water-stat small{display:block;color:#b9e7fa;font-size:11px;font-weight:850;letter-spacing:1px}.water-stat b{font-size:25px}
 .water-stage{min-height:330px;padding:30px 12px 34px;border-radius:22px;background:linear-gradient(155deg,#e7f2f7,#f8fcff 52%,#eaf5fa);border:1px solid #d7e8ef;display:flex;align-items:flex-end;justify-content:center;align-content:center;flex-wrap:wrap;gap:clamp(13px,2.8vw,25px);position:relative;overflow:hidden}
 .water-tube{height:clamp(142px,23vw,178px);width:clamp(38px,6vw,52px);position:relative;border:3px solid #a9c4d2;border-top:0;border-radius:4px 4px 19px 19px;background:linear-gradient(90deg,#ffffffb8,#ffffff40 38%,#ffffffa0);box-shadow:inset 5px 0 9px #ffffffb0,inset -5px 0 9px #9ab2c044,0 8px 15px #31556a20;cursor:pointer;display:flex;flex-direction:column-reverse;padding:4px 3px 5px;transition:transform .2s,border-color .2s;touch-action:manipulation}
 .water-tube:before{content:'';position:absolute;top:-4px;left:-4px;right:-4px;height:7px;border:2px solid #9eb9c8;border-radius:8px;background:#ffffffb8}.water-tube.selected{transform:translateY(-15px);border-color:#ffe58b;filter:drop-shadow(0 0 10px #ffe58b99)}.water-tube.hint-source{border-color:#75f0d0;filter:drop-shadow(0 0 10px #75f0d0aa)}.water-tube.pouring{animation:tube-pour .34s ease}
 @keyframes tube-pour{50%{transform:translateY(-8px) rotate(7deg)}}.water-layer{height:25%;width:100%;flex:none;border-radius:4px;background:linear-gradient(90deg,#ffffff48,transparent 32%,#00000014 85%),var(--liquid);border-top:1px solid #ffffff55;box-shadow:inset 0 3px 5px #ffffff32}
 .water-btn{border:1px solid #c9dce6;background:linear-gradient(#ffffff,#edf5f9);color:#345269;border-radius:13px;padding:10px 14px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:7px;font-weight:850;cursor:pointer;box-shadow:0 3px 8px #284b5e12}.water-btn:disabled{opacity:.4;cursor:not-allowed}.water-btn.primary{background:linear-gradient(#ffe99b,#ffbf59);color:#3b3440;border-color:#fff0b8}
 .water-actions{display:flex;justify-content:center;gap:9px;flex-wrap:wrap;margin-top:17px}.water-note{text-align:center;min-height:27px;margin:13px 0 2px;color:#c7efff;font-size:13px;font-weight:750}.water-overlay{position:absolute;inset:0;z-index:3;display:grid;place-items:center;text-align:center;padding:18px;background:#081c31ef;backdrop-filter:blur(6px)}.water-overlay-card{max-width:360px}.water-overlay-card h2{font-size:29px;margin:6px 0}.water-overlay-card p{color:#c4e7f6}
 @media(max-width:480px){.water-stage{gap:11px;padding:25px 5px;min-height:300px}.water-tube{height:138px;width:36px}.water-stats{gap:5px}.water-stat{padding:8px 4px}.water-stat b{font-size:21px}}
 @media(prefers-reduced-motion:reduce){.water-game *{animation:none!important;transition:none!important}}
 `}</style>
 <section className="water-game">
  <div className="water-top"><button className="water-btn" onClick={onBack}><ArrowLeft size={17}/> Arcade</button><div><div className="water-title">💧 WATER SORT</div><div className="water-sub">POUR · SORT · RELAX</div></div><div style={{display:'flex',gap:7}}><button className="water-btn" aria-label="Toggle sound" onClick={()=>setSound(v=>!v)}>{sound?<Volume2 size={17}/>:<VolumeX size={17}/>}</button><button className="water-btn" aria-label="How to play" onClick={()=>setHelp(true)}><HelpCircle size={17}/></button></div></div>
  <div className="water-stats"><div className="water-stat"><small>LEVEL</small><b>{level}</b></div><div className="water-stat"><small>MOVES</small><b>{moves}</b></div><div className="water-stat"><small>COLOURS</small><b>{count}</b></div></div>
  <div style={{textAlign:'center',fontWeight:850,color:'#55788d',fontSize:13,marginBottom:10}}>Sort each colour into its own tube</div>
  <div className="water-stage">{tubes.map((tube,i)=><button key={i} className={'water-tube'+(selected===i?' selected':'')+(hint?.[0]===i?' hint-source':'')+(pouring===i?' pouring':'')} onClick={()=>tap(i)} aria-label={'Tube '+(i+1)+', '+tube.length+' layers'+(tube.length?' top colour '+names.get(tube[tube.length-1]):', empty')} aria-pressed={selected===i}>{tube.map((c,j)=><span key={j} className="water-layer" style={{'--liquid':c} as React.CSSProperties}/>)}</button>)}
   {(paused||won)&&<div className="water-overlay"><div className="water-overlay-card"><div style={{fontSize:54}}>{won?'🏆':'⏸️'}</div><h2>{won?'Beautifully sorted!':'Take a breather'}</h2><p>{won?'Every colour is in its own tube. Ready for a trickier puzzle?':'Your puzzle is paused. Pick up right where you left off.'}</p><button className="water-btn primary" onClick={won?next:()=>setPaused(false)}>{won?'Next level':'Resume'}</button></div></div>}
  </div>
  <div className="water-note" aria-live="polite">{hint?'Hint: move the top colour from tube '+(hint[0]+1)+' to tube '+(hint[1]+1)+'.':'Tap a tube to lift it, then tap another tube to pour.'}</div>
  <div className="water-actions"><button className="water-btn" onClick={undo} disabled={!history.length||paused||won}><Undo2 size={17}/> Undo</button><button className="water-btn" onClick={showHint} disabled={paused||won}><Lightbulb size={17}/> Hint</button><button className="water-btn" onClick={()=>setPaused(v=>!v)} disabled={won}>{paused?<Play size={17}/>:<Pause size={17}/>} {paused?'Resume':'Pause'}</button><button className="water-btn" onClick={restart}><RotateCcw size={17}/> Restart</button></div>
  <p style={{textAlign:'center',fontSize:12,color:'#7894a5',margin:'16px 0 0'}}>Only matching top colours can be poured together. Each tube holds four layers. Empty tubes are your space to think!</p>
 </section>
 {help&&<div role="dialog" aria-modal="true" aria-labelledby="water-help" style={{position:'fixed',inset:0,zIndex:1000,background:'#061426dd',display:'grid',placeItems:'center',padding:18}} onPointerDown={e=>{if(e.target===e.currentTarget)setHelp(false);}}><div style={{maxWidth:420,width:'100%',background:'#f4f9fc',color:'#263f53',border:'1px solid #c7dce7',borderRadius:20,padding:22}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><h2 id="water-help">How to play</h2><button className="water-btn" onClick={()=>setHelp(false)}><X size={18}/></button></div><p>Sort the coloured layers so every non-empty tube contains just one colour.</p><ul style={{lineHeight:1.9}}><li>Tap a tube to pick it up, then tap a destination.</li><li>Pour only onto the same top colour or into an empty tube.</li><li>A tube can hold up to four layers.</li><li>Use Undo to reverse a move, or Hint for a suggested pour.</li><li>Complete the puzzle to unlock more colours and tubes.</li></ul><button className="water-btn primary" style={{width:'100%'}} onClick={()=>setHelp(false)}>Let's play!</button></div></div>}
 </div>;
}
```


---

## FILE: `src/WordArcade.tsx`

```tsx
import { useState } from 'react';
import { ArrowLeft, Candy, Gamepad2, Sparkles, Droplets } from 'lucide-react';
import TetrisGame from './TetrisGame';
import CandyMatch from './CandyMatch';
import WaterSort from './WaterSort';

export default function GameZone({userId,onBack,onStudySkill}:{userId:string;name:string;progress:Record<string,any>;onBack:()=>void;onStudySkill:(skill:string)=>void}) {
 const [game,setGame]=useState<'menu'|'blocks'|'candy'|'water'>('menu');
 if(game==='blocks')return <TetrisGame userId={userId} onBack={()=>setGame('menu')} onStudySkill={onStudySkill}/>;
 if(game==='candy')return <CandyMatch onBack={()=>setGame('menu')}/>;
 if(game==='water')return <WaterSort onBack={()=>setGame('menu')}/>;
 return <div className="page arcade-page" style={{maxWidth:980,margin:'0 auto'}}>
  <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:20}}><button className="btn outline" onClick={onBack}><ArrowLeft size={17}/> Back</button><div><div style={{fontSize:12,fontWeight:850,letterSpacing:1.5,opacity:.7}}>ISOMO ACADEMY · GAME ZONE</div><h1 style={{margin:'3px 0'}}>Game Zone</h1><p style={{margin:0,opacity:.72}}>Choose a game and enjoy a quick brain break.</p></div></div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))',gap:18}}>
   <button onClick={()=>setGame('blocks')} style={{textAlign:'left',padding:0,border:0,borderRadius:22,overflow:'hidden',cursor:'pointer',background:'linear-gradient(145deg,#152c52,#101827)',color:'white',boxShadow:'0 14px 35px #0002'}}>
    <div style={{padding:22,minHeight:230,display:'flex',flexDirection:'column',justifyContent:'space-between',background:'radial-gradient(circle at 85% 15%,#436ab8,#152c52 52%,#101827)'}}><div style={{display:'flex',justifyContent:'space-between'}}><span style={{fontWeight:900,letterSpacing:1}}>BLOCK PUZZLE</span><Gamepad2 size={25}/></div><div style={{display:'flex',justifyContent:'center',gap:6,transform:'rotate(-8deg)'}}>{['#38bdf8','#a78bfa','#4ade80','#fb7185'].map((c,i)=><span key={i} style={{width:43,height:43,borderRadius:9,background:c,boxShadow:'inset 0 3px 8px #fff8,0 5px 12px #0004'}}/>)}</div><div><h2 style={{fontSize:26,margin:'0 0 5px'}}>ISOMO Block Blast</h2><p style={{margin:0,color:'#d5e2ff'}}>Fit pieces, clear rows and columns, build combos.</p></div></div><div style={{padding:'13px 22px',fontWeight:850,background:'#0c1729'}}>Play Block Blast →</div>
   </button>
   <button onClick={()=>setGame('candy')} style={{textAlign:'left',padding:0,border:0,borderRadius:22,overflow:'hidden',cursor:'pointer',background:'linear-gradient(145deg,#6936a2,#211044)',color:'white',boxShadow:'0 14px 35px #0002'}}>
    <div style={{padding:22,minHeight:230,display:'flex',flexDirection:'column',justifyContent:'space-between',background:'radial-gradient(circle at 85% 15%,#b477d8,#6936a2 48%,#211044)'}}><div style={{display:'flex',justifyContent:'space-between'}}><span style={{fontWeight:900,letterSpacing:1}}>MATCH THREE</span><Candy size={25}/></div><div style={{display:'flex',justifyContent:'center',gap:10,fontSize:42,filter:'drop-shadow(0 5px 5px #27103b66)'}}><span>🍓</span><span>🍋</span><span>🍇</span><span>🍊</span></div><div><h2 style={{fontSize:26,margin:'0 0 5px'}}>Sweet Match</h2><p style={{margin:0,color:'#f0dcff'}}>Swap colourful sweets, make matches and trigger cascades.</p></div></div><div style={{padding:'13px 22px',fontWeight:850,background:'#35165f'}}>Play Sweet Match →</div>
   </button>


   <button onClick={()=>setGame('water')} style={{textAlign:'left',padding:0,border:0,borderRadius:22,overflow:'hidden',cursor:'pointer',background:'linear-gradient(145deg,#155d82,#0c233d)',color:'white',boxShadow:'0 14px 35px #0002'}}>
    <div style={{padding:22,minHeight:230,display:'flex',flexDirection:'column',justifyContent:'space-between',background:'radial-gradient(circle at 85% 15%,#48a9ce,#155d82 48%,#0c233d)'}}><div style={{display:'flex',justifyContent:'space-between'}}><span style={{fontWeight:900,letterSpacing:1}}>SORT & RELAX</span><Droplets size={25}/></div><div style={{display:'flex',justifyContent:'center',alignItems:'end',gap:12,height:76}}>{[['#ff6384','#42c7f4','#ffd34e'],['#9b7cff','#53d69a'],['#ff9852','#ed75df','#a8dc55']].map((colors,i)=><div key={i} style={{width:25,height:65,border:'2px solid #d7f4ffbb',borderTop:0,borderRadius:'3px 3px 12px 12px',display:'flex',flexDirection:'column-reverse',padding:2,background:'#ffffff18',boxShadow:'inset 2px 0 5px #fff5'}}>{colors.map((c,j)=><span key={j} style={{height:'25%',background:c,borderRadius:3}}/>)}</div>)}</div><div><h2 style={{fontSize:26,margin:'0 0 5px'}}>Water Sort</h2><p style={{margin:0,color:'#d4f2ff'}}>Pour colourful layers into matching tubes. Relax, plan and solve.</p></div></div><div style={{padding:'13px 22px',fontWeight:850,background:'#0a304a'}}>Play Water Sort →</div>
   </button>
  </div>
  <p style={{textAlign:'center',opacity:.65,fontSize:13,marginTop:20}}><Sparkles size={14} style={{verticalAlign:'middle'}}/> More games and challenges will appear here.</p>
 </div>;
}

```


---

## FILE: `src/dms.css`

```css
.isomo-dms{margin:24px 0;border:1px solid #dbe7e6}
.isomo-dms .panel-head h2{display:flex;align-items:center;gap:9px;margin:7px 0}
.dms-stats{grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin:18px 0}
.dms-toolbar{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin:18px 0}
.dms-tabs,.dms-actions,.dms-row-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dms-search{display:flex;align-items:center;gap:8px;border:1px solid #d5dfdf;border-radius:10px;padding:0 11px;background:#fff;min-height:42px}
.dms-search input{border:0;outline:0;min-width:180px;padding:9px 0;background:transparent;color:#183b3b}
.dms-form{margin:14px 0;padding:18px;border:1px solid #dce7e6}
.dms-form h3{margin:0 0 14px}
.dms-table-wrap{width:100%;overflow-x:auto;border:1px solid #e0e8e7;border-radius:12px}
.dms-table{width:100%;border-collapse:collapse;min-width:850px;background:#fff;font-size:13px}
.dms-table th{background:#edf5f3;color:#244746;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.04em;padding:12px 11px;white-space:nowrap}
.dms-table td{padding:12px 11px;border-top:1px solid #e8eeee;vertical-align:middle;color:#334b4a}
.dms-table td strong,.dms-table td small{display:block}
.dms-table td small{font-size:11px;color:#788987;margin-top:4px}
.dms-table a{display:inline-flex;align-items:center;gap:5px;color:#087f78;font-weight:650;text-decoration:none}
.dms-status{display:inline-block;padding:5px 8px;border-radius:20px;background:#edf2f2;color:#435b59;font-size:11px;font-weight:700;white-space:nowrap}
.dms-status.approved,.dms-status.published{background:#e2f0e8;color:#17633c}
.dms-status.expired{background:#fce4d6;color:#a13d25}
.dms-status.in-review,.dms-status.pending-approval{background:#fff2cc;color:#775a12}
.dms-empty{text-align:center!important;padding:28px!important;color:#73827f!important}
.dms-row-actions{flex-wrap:nowrap}
.dms-row-actions .btn{padding:7px 9px;min-height:34px}
@media(max-width:700px){.dms-toolbar{align-items:stretch}.dms-tabs,.dms-actions{width:100%}.dms-actions>*{flex:1}.dms-search{flex:1}.dms-search input{min-width:0;width:100%}.dms-tabs .btn{flex:1;justify-content:center}.isomo-dms .panel-head{align-items:flex-start}}

```


---

## FILE: `src/index.css`

```css
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
:root {
  font-family: 'DM Sans', sans-serif;
  color: #1b2a3b;
  background: #f5f7f8;
  font-synthesis: none;
  text-rendering: optimizeLegibility;
}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  min-width: 320px;
}
.entry-screen { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: radial-gradient(circle at top right, #e5eee9, #f5f7f8 55%); }
.entry-card { width: min(100%, 620px); background: #fff; border: 1px solid #e1e9e8; border-radius: 22px; padding: clamp(24px, 5vw, 48px); box-shadow: 0 22px 70px #19374612; }
.entry-logo { display: block; width: 190px; max-height: 88px; object-fit: contain; background: #102b3a; border-radius: 10px; padding: 10px; margin-bottom: 30px; }
.entry-card h1 { font: 800 clamp(27px, 4vw, 36px)/1.2 Manrope; color: #183747; margin: 12px 0; }
.entry-card > p { color: #6f8187; font-size: 13px; line-height: 1.7; }
.entry-options { display: grid; gap: 12px; margin: 24px 0; }
.entry-option { text-align: left; display: grid; gap: 7px; padding: 18px; border: 1px solid #dce7e5; border-radius: 13px; background: #fff; color: #234352; }
.entry-option:hover { border-color: #d5aa57; background: #fcfaf5; }
.entry-option strong { font: 800 16px Manrope; }
.entry-option span { font-size: 12px; line-height: 1.6; color: #71838a; }
.guest-option { background: #f6f8f7; }
.entry-card small { color: #87969a; line-height: 1.6; }
.lesson-pathway { background: #fff; border: 1px solid #e3eaea; border-radius: 16px; padding: 22px; margin: 24px 0; }
.lesson-pathway h2 { font: 800 21px Manrope; color: #234454; margin: 8px 0; }
.lesson-pathway p { font-size: 12px; line-height: 1.7; color: #73838a; }
.lesson-video { position: relative; width: 100%; aspect-ratio: 16/9; overflow: hidden; border-radius: 12px; background: #102b3a; margin-top: 16px; }
.lesson-video iframe { width: 100%; height: 100%; border: 0; }
.lesson-steps { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 9px; margin-top: 14px; }
.lesson-steps span { background: #eff5f2; color: #476c60; border-radius: 9px; padding: 10px; font-size: 11px; }
@media (max-width: 700px) { .lesson-steps { grid-template-columns: 1fr; } .entry-card { padding: 25px 20px; } }
button,
a,
textarea {
  font: inherit;
}
button {
  cursor: pointer;
}
.shell {
  min-height: 100vh;
}
.sidebar {
  width: 246px;
  background: #102b3a;
  color: #d9e6e8;
  position: fixed;
  inset: 0 auto 0 0;
  padding: 29px 18px;
  display: flex;
  flex-direction: column;
  z-index: 5;
}
.brand {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 0 10px 43px;
  color: #fff;
}
.brand-mark,
.mobile-brand .brand-mark {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: #d6a84e;
  color: #123344;
  display: grid;
  place-items: center;
  font: 800 25px Manrope;
}
.brand strong {
  display: block;
  letter-spacing: 2.7px;
  font: 800 16px Manrope;
}
.brand span {
  display: block;
  font-size: 9px;
  letter-spacing: 4px;
  color: #9db6bc;
  margin-top: 3px;
}
.side-label,
.eyebrow {
  font-size: 10px;
  letter-spacing: 1.7px;
  font-weight: 700;
  color: #a6bdc2;
}
.side-label {
  padding: 0 12px 13px;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 13px;
  border: 0;
  background: transparent;
  color: #b7cbd0;
  padding: 13px 12px;
  border-radius: 10px;
  text-align: left;
  font-size: 13px;
  margin: 2px 0;
}
.nav-item.selected {
  background: #214554;
  color: #fff;
}
.nav-item.selected svg {
  color: #e0b45d;
}
.nav-tag {
  font-size: 9px;
  background: #315766;
  border-radius: 20px;
  padding: 4px 7px;
  margin-left: auto;
}
.sidebar-bottom {
  margin-top: auto;
}
.goal-card {
  background: #1a3c4b;
  border: 1px solid #31515d;
  border-radius: 14px;
  padding: 16px;
  margin-bottom: 17px;
}
.goal-icon {
  color: #e1b65e;
}
.goal-card strong {
  display: block;
  font-size: 12px;
  margin-top: 10px;
}
.goal-number {
  font: 800 27px Manrope;
  color: #f0c96e;
  margin-top: 5px;
}
.goal-card p {
  font-size: 11px;
  line-height: 1.6;
  color: #b0c6ca;
  margin-bottom: 0;
}
.side-link {
  color: #a7bdc1;
  font-size: 11px;
  text-decoration: none;
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 0 6px;
}
.main {
  margin-left: 246px;
  min-height: 100vh;
}
.topbar {
  height: 70px;
  background: #fff;
  border-bottom: 1px solid #e8edef;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4.2%;
  position: sticky;
  top: 0;
  z-index: 4;
}
.breadcrumb {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 12px;
  color: #87959c;
}
.breadcrumb b {
  color: #203545;
}
.top-right {
  display: flex;
  align-items: center;
  gap: 18px;
}
.streak {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #6f7d82;
  font-size: 11px;
}
.streak svg {
  color: #d5a449;
}
.avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #e4eeeb;
  color: #315c55;
  display: grid;
  place-items: center;
  font-size: 10px;
  font-weight: 700;
}
.mobile-brand {
  display: none;
}
.page {
  max-width: 1250px;
  margin: 0 auto;
  padding: 35px 4.2% 20px;
}
.hero {
  background: #133545;
  border-radius: 20px;
  min-height: 315px;
  display: flex;
  position: relative;
  overflow: hidden;
  padding: 42px 48px;
  color: #fff;
}
.hero-copy {
  position: relative;
  z-index: 2;
  max-width: 590px;
}
.hero .eyebrow {
  color: #e4bd69;
}
.hero .eyebrow span,
.live-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  background: #e6b85d;
  border-radius: 50%;
  margin-right: 7px;
}
.hero h1,
.page-intro h1 {
  font: 800 clamp(27px, 3.1vw, 40px)/1.18 Manrope;
  letter-spacing: -1.4px;
  margin: 17px 0 12px;
}
.hero h1 em {
  font-style: normal;
  color: #e9c36f;
}
.hero-copy > p {
  font-size: 13px;
  line-height: 1.8;
  color: #c4d5d8;
  max-width: 550px;
  margin: 0 0 22px;
}
.hero-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.btn {
  border: 0;
  border-radius: 9px;
  padding: 12px 17px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  font-size: 12px;
  font-weight: 700;
  transition: 0.2s;
}
.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.btn.primary {
  background: #d9ad58;
  color: #173342;
}
.btn.primary:hover {
  background: #efc875;
  transform: translateY(-1px);
}
.btn.ghost-light {
  background: #284c5b;
  color: #f5f8f8;
  border: 1px solid #496775;
}
.btn.outline {
  background: #fff;
  border: 1px solid #dce4e6;
  color: #365262;
}
.btn.danger {
  background: #fff0ed;
  color: #b94d3c;
}
.btn.full {
  width: 100%;
}
.hero-foot {
  display: flex;
  gap: 19px;
  margin-top: 21px;
  color: #b8ccce;
  font-size: 10px;
}
.hero-foot span {
  display: flex;
  gap: 6px;
  align-items: center;
}
.hero-foot svg {
  color: #d9b15d;
}
.hero-art {
  position: absolute;
  right: 5%;
  top: 0;
  bottom: 0;
  width: 370px;
  display: grid;
  place-items: center;
}
.orbit {
  position: absolute;
  border: 1px solid #42616b;
  border-radius: 50%;
  width: 270px;
  height: 270px;
}
.orbit-two {
  width: 215px;
  height: 215px;
  border-color: #345766;
}
.hero-medal {
  width: 145px;
  height: 145px;
  border-radius: 50%;
  background: #e3b65e;
  color: #173747;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-shadow:
    0 0 0 13px #d9ad5820,
    0 20px 55px #071e2c66;
  z-index: 1;
}
.hero-medal strong {
  font: 800 34px Manrope;
  margin-top: 2px;
}
.hero-medal span {
  font-size: 8px;
  letter-spacing: 2px;
  font-weight: 800;
}
.float-card {
  position: absolute;
  background: #fff;
  color: #264251;
  border-radius: 9px;
  padding: 10px 13px;
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 10px;
  font-weight: 700;
  box-shadow: 0 9px 25px #061c2b55;
}
.float-card svg {
  color: #c3943d;
}
.card-a {
  top: 43px;
  left: 7px;
}
.card-b {
  right: -1px;
  top: 112px;
}
.card-c {
  bottom: 43px;
  left: 30px;
}
.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: end;
  margin: 34px 0 15px;
}
.eyebrow.dark {
  color: #87969b;
  font-size: 9px;
}
.section-heading h2,
.area-heading h2 {
  font: 800 20px Manrope;
  margin: 6px 0 0;
  color: #203849;
}
.text-button {
  background: none;
  border: 0;
  color: #507b77;
  font-size: 11px;
  font-weight: 700;
  display: flex;
  gap: 7px;
  align-items: center;
}
.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
}
.stat-card,
.panel,
.skill-card,
.practice-card,
.result-card {
  background: #fff;
  border: 1px solid #e7edef;
  border-radius: 13px;
}
.stat-card {
  padding: 18px 20px;
}
.stat-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  margin-bottom: 12px;
}
.stat-icon svg {
  width: 17px;
}
.stat-icon.teal {
  background: #e6f2ef;
  color: #46877b;
}
.stat-icon.gold {
  background: #fbf2df;
  color: #b88c35;
}
.stat-icon.purple {
  background: #f0ebf8;
  color: #8065a7;
}
.stat-label {
  font-size: 10px;
  color: #849298;
}
.stat-value {
  font: 800 26px Manrope;
  margin: 4px 0 10px;
  color: #1b3545;
}
.stat-value small {
  font: 500 11px 'DM Sans';
  color: #95a1a5;
}
.mini-track {
  height: 5px;
  background: #edf1f1;
  border-radius: 9px;
  overflow: hidden;
  flex: 1;
}
.mini-track span {
  height: 100%;
  display: block;
  background: #6a9d91;
  border-radius: 9px;
}
.stat-note {
  font-size: 10px;
  color: #91a0a4;
}
.two-col {
  display: grid;
  grid-template-columns: 1.55fr 1fr;
  gap: 15px;
  margin-top: 17px;
}
.panel {
  padding: 20px;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.panel h3 {
  font: 800 17px Manrope;
  margin: 5px 0 0;
  color: #203849;
}
.skill-list {
  margin-top: 12px;
}
.skill-row {
  display: flex;
  align-items: center;
  width: 100%;
  gap: 12px;
  padding: 11px 0;
  border: 0;
  border-top: 1px solid #eff2f2;
  background: #fff;
  text-align: left;
}
.skill-icon {
  width: 37px;
  height: 37px;
  flex: 0 0 37px;
  border-radius: 10px;
  display: grid;
  place-items: center;
}
.skill-icon.reading {
  background: #e9f2ef;
  color: #56877b;
}
.skill-icon.listening {
  background: #eaf0f8;
  color: #607ca4;
}
.skill-icon.writing {
  background: #fbf1df;
  color: #ae873f;
}
.skill-icon.speaking {
  background: #f1ebf8;
  color: #8769a9;
}
.skill-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 120px;
}
.skill-meta strong {
  font-size: 11px;
  color: #2a3e4c;
}
.skill-meta span {
  font-size: 9px;
  color: #9aa6a9;
}
.skill-progress {
  margin-left: auto;
  width: 100px;
  display: flex;
  align-items: center;
  gap: 7px;
}
.skill-progress small {
  font-size: 9px;
  color: #7d8b90;
}
.muted {
  color: #aeb9bb;
}
.focus-panel {
  background: #f0f5f2;
  border-color: #e1ebe5;
}
.focus-panel h3 {
  font-size: 19px;
  line-height: 1.35;
  margin: 13px 0 9px;
  max-width: 260px;
}
.focus-panel > p {
  font-size: 11px;
  color: #72837e;
  line-height: 1.7;
}
.focus-stat {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: #61766f;
  margin: 23px 0 8px;
}
.focus-stat strong {
  color: #315c50;
}
.mini-track.large {
  height: 7px;
  margin-bottom: 19px;
}
.quote {
  border-top: 1px solid #dbe7e0;
  margin-top: 18px;
  padding-top: 13px;
  font-size: 10px;
  color: #71867e;
  font-style: italic;
}
.resource-strip {
  display: flex;
  align-items: center;
  gap: 15px;
  padding: 17px 19px;
  background: #fff;
  border: 1px solid #e7edef;
  border-radius: 13px;
  margin: 17px 0 25px;
}
.resource-icon {
  width: 40px;
  height: 40px;
  border-radius: 11px;
  background: #f8f0df;
  color: #b88c35;
  display: grid;
  place-items: center;
}
.resource-strip > div:nth-child(2) {
  flex: 1;
}
.resource-strip strong {
  font-size: 12px;
}
.resource-strip p {
  font-size: 10px;
  color: #849297;
  margin: 4px 0 0;
}
.page-intro {
  margin: 5px 0 25px;
}
.page-intro h1 {
  font-size: 33px;
  color: #1d3747;
  margin: 9px 0;
}
.page-intro p {
  color: #7c8c92;
  font-size: 13px;
  line-height: 1.7;
  margin: 0;
  max-width: 690px;
}
.area-heading {
  display: flex;
  align-items: baseline;
  gap: 13px;
  margin: 26px 0 12px;
}
.area-heading h2 {
  font-size: 17px;
}
.area-heading span {
  font-size: 10px;
  color: #8d9b9f;
}
.skill-cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}
.skill-card {
  padding: 16px;
  text-align: left;
  transition: 0.18s;
}
.skill-card:hover {
  border-color: #aac8bc;
  transform: translateY(-2px);
  box-shadow: 0 8px 20px #1c3e4910;
}
.skill-card-top {
  display: flex;
  justify-content: space-between;
  margin: 13px 0 7px;
  font-size: 9px;
  color: #8d9a9d;
}
.skill-card > strong {
  font: 700 14px Manrope;
  color: #263e4c;
}
.skill-card > p {
  font-size: 10px;
  line-height: 1.6;
  color: #819095;
  min-height: 33px;
}
.skill-card-bottom {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-top: 13px;
}
.skill-card-bottom small {
  font-size: 9px;
  color: #849298;
  white-space: nowrap;
}
.skill-card-bottom svg {
  color: #71928a;
}
.narrow {
  max-width: 870px;
}
.back-link {
  border: 0;
  background: none;
  color: #63857d;
  font-size: 11px;
  margin-bottom: 17px;
}
.practice-head {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 21px;
}
.practice-icon {
  width: 48px;
  height: 48px;
  border-radius: 13px;
  background: #e5efeb;
  color: #4c8175;
  display: grid;
  place-items: center;
}
.practice-head h1 {
  font: 800 24px Manrope;
  margin: 3px 0;
}
.practice-head p {
  font-size: 11px;
  color: #87959a;
  margin: 0;
}
.time-chip {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  background: #fff;
  border: 1px solid #e5ebeb;
  border-radius: 20px;
  padding: 8px 11px;
  font-size: 10px;
  color: #647a7e;
  white-space: nowrap;
}
.practice-card {
  padding: 24px;
}
.task-label {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 1.7px;
  color: #b18a42;
}
.practice-card h2 {
  font: 700 18px Manrope;
  margin: 8px 0 16px;
}
.prompt-box {
  background: #f5f8f7;
  border-left: 3px solid #75a194;
  padding: 16px;
  border-radius: 0 9px 9px 0;
  font-size: 13px;
  line-height: 1.8;
  color: #344a55;
  margin: 14px 0 18px;
}
.word-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 9px;
}
.word-option,
.option {
  background: #fff;
  border: 1px solid #e2e9e9;
  border-radius: 9px;
  padding: 12px;
  text-align: left;
  font-size: 12px;
  color: #425761;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.word-option.chosen,
.option.chosen {
  border-color: #659889;
  background: #f0f7f3;
  color: #315e52;
}
.option-list {
  display: grid;
  gap: 9px;
}
.option {
  justify-content: flex-start;
  gap: 12px;
  line-height: 1.5;
}
.option > span {
  width: 24px;
  height: 24px;
  border: 1px solid #dce5e5;
  border-radius: 7px;
  display: grid;
  place-items: center;
  font-size: 10px;
  font-weight: 700;
  flex: 0 0 24px;
}
.option.chosen > span {
  background: #5e8f81;
  color: white;
  border-color: #5e8f81;
}
.answer-box {
  width: 100%;
  min-height: 145px;
  resize: vertical;
  border: 1px solid #dfe7e7;
  border-radius: 10px;
  padding: 14px;
  font-size: 13px;
  line-height: 1.7;
  color: #263c49;
  outline: none;
}
.answer-box:focus {
  border-color: #78a396;
  box-shadow: 0 0 0 3px #6c9e901a;
}
.answer-box::placeholder {
  color: #a7b2b4;
}
.audio-play {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: #eaf2ef;
  border: 0;
  border-radius: 8px;
  color: #426e63;
  padding: 10px 13px;
  font-size: 11px;
  font-weight: 700;
  margin: 5px 0 12px;
}
.record-tools {
  display: flex;
  align-items: center;
  gap: 13px;
  margin: 12px 0;
}
.record-ready {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #5c8a79;
  font-size: 10px;
}
.hint {
  font-size: 10px;
  color: #87969a;
}
.submit-btn {
  margin-top: 16px;
}
.result-card {
  padding: 23px;
  margin-top: 17px;
  border-color: #d9e8df;
}
.result-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.result-top h2 {
  font: 700 19px Manrope;
  margin: 5px 0;
}
.score-circle {
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: #e8f2ed;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #35695b;
}
.score-circle strong {
  font: 800 22px Manrope;
}
.score-circle span {
  font-size: 8px;
}
.result-track {
  height: 7px;
  background: #edf1ef;
  border-radius: 8px;
  margin: 17px 0;
}
.result-track span {
  display: block;
  height: 100%;
  background: #6b9b8a;
  border-radius: 8px;
}
.result-card > p {
  font-size: 12px;
  line-height: 1.7;
  color: #62777a;
}
.feedback-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin: 17px 0;
}
.feedback-grid > div {
  background: #f7f9f8;
  border-radius: 9px;
  padding: 13px;
}
.feedback-grid strong {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  color: #436d60;
}
.feedback-grid p {
  font-size: 10px;
  color: #78888c;
  line-height: 1.5;
}
.score-disclaimer {
  font-size: 9px !important;
  color: #9ba7a8 !important;
}
.library-feature {
  background: #163949;
  border-radius: 16px;
  padding: 25px;
  display: flex;
  align-items: center;
  gap: 20px;
  color: white;
  margin: 24px 0;
}
.library-feature-icon {
  width: 58px;
  height: 58px;
  border-radius: 15px;
  background: #e3b65e;
  color: #173747;
  display: grid;
  place-items: center;
  flex: 0 0 58px;
}
.library-feature .eyebrow {
  color: #e6c16e;
}
.library-feature h2 {
  font: 800 21px Manrope;
  margin: 7px 0;
}
.library-feature p {
  font-size: 11px;
  color: #c0d0d3;
  line-height: 1.6;
  margin: 0;
}
.resource-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}
.resource-card {
  background: white;
  border: 1px solid #e5ebeb;
  border-radius: 12px;
  padding: 16px;
  text-decoration: none;
  color: #263d4a;
  display: flex;
  flex-direction: column;
  min-height: 170px;
  transition: 0.2s;
}
.resource-card:hover {
  border-color: #9cbcaf;
  transform: translateY(-2px);
}
.resource-kind {
  font-size: 9px;
  color: #b08740;
  font-weight: 700;
  margin-bottom: 13px;
}
.resource-card strong {
  font: 700 13px Manrope;
  line-height: 1.4;
}
.resource-card p {
  font-size: 10px;
  line-height: 1.6;
  color: #819096;
}
.resource-open {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #598176;
  font-size: 10px;
  font-weight: 700;
  margin-top: auto;
}
.note-box {
  background: #f0f5f2;
  border: 1px solid #e0eae4;
  border-radius: 11px;
  padding: 16px 18px;
  margin: 18px 0;
}
.note-box strong {
  font-size: 11px;
  color: #3d655a;
}
.note-box p {
  font-size: 10px;
  line-height: 1.7;
  color: #758781;
  margin: 6px 0 0;
}
.mock-intro {
  background: #fff;
  border: 1px solid #e5ebeb;
  border-radius: 16px;
  padding: 28px;
  text-align: center;
}
.mock-clock {
  width: 115px;
  height: 115px;
  border-radius: 50%;
  background: #eff5f1;
  color: #4e8274;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: 0 auto 18px;
}
.mock-clock strong {
  font: 800 27px Manrope;
  margin-top: 4px;
}
.mock-clock span {
  font-size: 8px;
  letter-spacing: 2px;
}
.mock-intro h2 {
  font: 800 20px Manrope;
  max-width: 450px;
  margin: 0 auto 15px;
}
.mock-facts {
  display: flex;
  justify-content: center;
  gap: 17px;
  flex-wrap: wrap;
  margin: 17px 0;
}
.mock-facts span {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  color: #628077;
}
.mock-facts svg {
  width: 14px;
  color: #6c9a88;
}
.mock-intro > p {
  font-size: 10px;
  color: #8b999d;
  line-height: 1.7;
  max-width: 560px;
  margin: 20px auto;
}
.mock-intro .btn {
  max-width: 320px;
}
.mock-live {
  background: #fff;
  border: 1px solid #e4ebeb;
  border-radius: 15px;
  padding: 24px;
}
.mock-live-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.live-label {
  font-size: 9px;
  letter-spacing: 1.3px;
  color: #68837a;
  font-weight: 800;
}
.live-dot {
  background: #65a18d;
}
.timer {
  display: flex;
  align-items: center;
  gap: 7px;
  font: 800 17px Manrope;
  color: #203b4a;
}
.mock-progress {
  height: 5px;
  background: #edf1f1;
  border-radius: 8px;
  margin: 15px 0 20px;
}
.mock-progress span {
  height: 100%;
  display: block;
  background: #76a292;
  border-radius: 8px;
}
.mock-meta {
  display: flex;
  gap: 8px;
  margin-bottom: 15px;
}
.mock-meta span {
  background: #f0f5f2;
  color: #628176;
  border-radius: 20px;
  padding: 6px 9px;
  font-size: 9px;
}
.mock-live h2 {
  font: 700 19px/1.5 Manrope;
  margin: 0 0 18px;
}
.mock-answer {
  margin-top: 7px;
}
.mock-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 18px;
}
.mock-footer > span {
  font-size: 10px;
  color: #88969a;
}
.end-early {
  background: none;
  border: 0;
  color: #9a7770;
  font-size: 10px;
  margin-top: 18px;
}
.results-layout {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.estimate-pill {
  background: #f9f1df;
  color: #a37b32;
  border-radius: 20px;
  padding: 6px 9px;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 1px;
}
.overall-score {
  text-align: center;
  padding: 23px 0 17px;
}
.overall-score strong {
  font: 800 54px Manrope;
  color: #244858;
}
.overall-score > span {
  font-size: 13px;
  color: #94a0a2;
}
.overall-score p {
  font-size: 10px;
  color: #8c9a9d;
}
.subscore-list {
  display: grid;
  gap: 14px;
  margin-top: 17px;
}
.subscore {
  display: flex;
  align-items: center;
  gap: 12px;
}
.subscore > span {
  font-size: 10px;
  color: #64777d;
  width: 115px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.subscore strong {
  font-size: 10px;
  color: #3f6159;
  width: 25px;
  text-align: right;
}
.empty-state {
  text-align: center;
  padding: 35px 10px;
  color: #6f9285;
}
.empty-state h3 {
  font: 700 16px Manrope;
  color: #294452;
}
.empty-state p {
  font-size: 11px;
  color: #87959a;
  line-height: 1.6;
}
.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 4.2%;
  border-top: 1px solid #e5ebeb;
  color: #9aa6a8;
  font-size: 9px;
  letter-spacing: 0.4px;
}
.footer a {
  display: flex;
  gap: 5px;
  align-items: center;
  color: #67877e;
  text-decoration: none;
}
.notice {
  position: fixed;
  z-index: 10;
  top: 80px;
  left: 50%;
  transform: translateX(-50%);
  background: #fff5e6;
  border: 1px solid #ecd5a9;
  color: #765c2d;
  border-radius: 9px;
  padding: 10px 14px;
  font-size: 11px;
  display: flex;
  align-items: center;
  gap: 12px;
  box-shadow: 0 8px 25px #142f351c;
  max-width: 90vw;
}
.notice button {
  border: 0;
  background: none;
  color: inherit;
  display: grid;
  place-items: center;
}
@media (max-width: 1100px) {
  .hero-art {
    right: 1%;
    transform: scale(0.85);
  }
  .hero-copy {
    max-width: 530px;
  }
  .resource-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .skill-cards {
    grid-template-columns: repeat(2, 1fr);
  }
}
@media (max-width: 780px) {
  .sidebar {
    display: none;
  }
  .main {
    margin-left: 0;
  }
  .topbar {
    height: 60px;
    padding: 0 18px;
  }
  .mobile-brand {
    display: flex;
    align-items: center;
    gap: 9px;
    font: 800 12px Manrope;
    letter-spacing: 1px;
    color: #183747;
  }
  .mobile-brand .brand-mark {
    width: 30px;
    height: 30px;
    font-size: 19px;
    border-radius: 9px;
  }
  .breadcrumb,
  .streak {
    display: none;
  }
  .page {
    padding: 24px 17px 15px;
  }
  .hero {
    padding: 28px 23px;
    min-height: 390px;
  }
  .hero-copy {
    max-width: 100%;
  }
  .hero h1 {
    font-size: 29px;
  }
  .hero-copy > p {
    font-size: 12px;
    max-width: 100%;
  }
  .hero-art {
    opacity: 0.18;
    right: -70px;
    top: 80px;
    transform: scale(0.75);
  }
  .hero-foot {
    flex-direction: column;
    gap: 7px;
  }
  .section-heading {
    margin-top: 26px;
  }
  .section-heading h2 {
    font-size: 17px;
  }
  .stats-grid {
    grid-template-columns: 1fr 1fr;
  }
  .stat-card:last-child {
    grid-column: span 2;
  }
  .two-col,
  .results-layout {
    grid-template-columns: 1fr;
  }
  .skill-progress {
    width: 78px;
  }
  .resource-strip {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .resource-strip .btn {
    margin-left: 55px;
  }
  .page-intro h1 {
    font-size: 28px;
  }
  .skill-cards {
    grid-template-columns: 1fr 1fr;
  }
  .resource-grid {
    grid-template-columns: 1fr 1fr;
  }
  .footer {
    padding: 18px;
    gap: 8px;
    flex-wrap: wrap;
  }
  .practice-head {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .practice-head > div:nth-child(2) {
    flex: 1;
    min-width: 180px;
  }
  .time-chip {
    margin-left: 60px;
  }
  .practice-card {
    padding: 17px;
  }
  .word-grid {
    grid-template-columns: 1fr 1fr;
  }
  .feedback-grid {
    grid-template-columns: 1fr;
  }
  .library-feature {
    align-items: flex-start;
    padding: 20px;
  }
  .library-feature h2 {
    font-size: 17px;
  }
  .mock-live {
    padding: 17px;
  }
}
/* Logo contrast refinement: the supplied ISOMO logo is white, so keep it on a deep-teal brand plate. */
.isomo-logo {
  display: block;
  background: #123b45;
  border: 1px solid #285a5e;
  border-radius: 12px;
  padding: 10px 12px;
  box-shadow: 0 5px 16px #123b4518;
}
.entry-logo {
  background: #123b45;
  border: 1px solid #285a5e;
  border-radius: 12px;
  padding: 12px;
  box-shadow: 0 6px 18px #123b4520;
}
.mobile-logo {
  width: 124px;
  height: 48px;
  padding: 6px 9px;
  border-radius: 9px;
}
.mobile-brand {
  background: transparent;
  padding: 0;
}
.sidebar .isomo-logo {
  width: 190px;
  height: 88px;
  object-position: center;
  margin: -10px 0 25px 0;
}
@media (max-width: 780px) {
  .sidebar .isomo-logo { width: 140px; }
  .mobile-brand { background: transparent; padding: 0; }
  .mobile-logo { width: 124px; height: 48px; }
}

@media (max-width: 430px) {
  .skill-cards,
  .resource-grid {
    grid-template-columns: 1fr;
  }
  .stats-grid {
    gap: 8px;
  }
  .stat-card {
    padding: 14px;
  }
  .skill-card > p {
    min-height: 0;
  }
  .hero-actions .btn {
    width: 100%;
  }
  .mock-facts {
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }
  .subscore > span {
    width: 88px;
  }
  .area-heading {
    align-items: flex-start;
    flex-direction: column;
    gap: 2px;
  }
  .time-chip {
    margin-left: 0;
  }
  .footer span:nth-child(2) {
    display: none;
  }
}

/* Isomo Academy visual identity: deep teal, warm gold and calm learning neutrals. */
.sidebar { background: #123B45; }
.brand { padding: 0 8px 38px; }
.isomo-logo { display:block; width:178px; height:82px; object-fit:contain; object-position:left center; margin:-14px 0 22px 3px; }
.mobile-logo { width:116px; height:46px; margin:0; object-position:center; }
.mobile-brand { background:#123B45; border-radius:8px; padding:3px 9px; }
.account-button { border:1px solid #d7e0e2; background:#fff; color:#173a48; border-radius:9px; padding:8px 12px; font-size:11px; font-weight:700; }
.account-button:disabled { opacity:.5; cursor:wait; }
.mastery-gate { background:#f1f6f5; color:#34565a; border-left:3px solid #d6a84e; padding:12px 14px; border-radius:8px; font-size:12px; line-height:1.6; margin:16px 0; }
.teacher-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:18px; margin-bottom:20px; }
.teacher-panel { padding:24px; margin-bottom:18px; }
.teacher-panel h2 { display:flex; align-items:center; gap:9px; }
.teacher-input { width:100%; border:1px solid #dce5e7; border-radius:9px; padding:12px 13px; margin:10px 0 14px; color:#203545; background:#fff; }
.class-list { display:flex; flex-direction:column; gap:10px; }
.class-row { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:13px 0; border-bottom:1px solid #e9eff0; }
.class-row > div { flex:1; min-width:0; }
.class-row strong,.class-row span { display:block; }
.class-row span { color:#71838a; font-size:11px; margin-top:5px; }
.class-row .mini-track { margin-top:9px; max-width:260px; }
@media (max-width:780px) { .teacher-grid { grid-template-columns:1fr; } .isomo-logo { width:140px; } .mobile-logo { width:116px; } .top-right { gap:8px; } .account-button { padding:7px 8px; font-size:10px; } .class-row { align-items:flex-start; flex-direction:column; } }

/* Bright Isomo-inspired palette: warm light surfaces, vivid gold, fresh teal and coral accents. */
:root {
  color: #183b43;
  background: #fffdf8;
}
body, .shell { background: #fffdf8; color: #183b43; }
.entry-screen {
  background: radial-gradient(circle at 88% 8%, #ffe9a8 0, transparent 32%), linear-gradient(135deg, #f4fffb, #fff9e9 72%);
}
.entry-card { border-color: #f0e5c9; box-shadow: 0 22px 70px #244a4214; }
.entry-logo { background: #fff; border: 1px solid #edf0e8; }
.entry-card h1 { color: #173d46; }
.entry-option { border-color: #e4eee8; color: #214a50; }
.entry-option:hover { border-color: #e9b93f; background: #fff9e8; }
.guest-option { background: #f0fbf7; }
.lesson-pathway { border-color: #e6eee6; background: #fff; }
.lesson-pathway h2 { color: #1d5351; }
.lesson-video { background: #183f49; }
.lesson-steps span { background: #e8f8f2; color: #267467; }
.sidebar {
  background: #fffdf7;
  color: #36545a;
  border-right: 1px solid #f0e8d6;
  box-shadow: 5px 0 24px #234a4208;
}
.brand { color: #173d46; }
.brand strong { color: #173d46; }
.brand span, .side-label, .eyebrow { color: #718b86; }
.brand-mark, .mobile-brand .brand-mark { background: #f5c84b; color: #173d46; }
.nav-item { color: #526d70; }
.nav-item:hover { background: #fff6dc; color: #1c5551; }
.nav-item.selected { background: #fff0bd; color: #174b4b; }
.nav-item.selected svg { color: #c58d12; }
.nav-tag { background: #e2f5ed; color: #267366; }
.goal-card { background: linear-gradient(145deg, #e6f8ef, #fff2ca); border: 1px solid #d8eadc; color: #1c4e4b; }
.goal-card p { color: #587b70; }
.goal-icon, .goal-number { color: #b77e08; }
.side-link { color: #547b73; }
.main { background: #fffdf8; }
.topbar { background: #ffffffed; border-bottom-color: #f0eadc; }
.breadcrumb { color: #84938e; }
.breadcrumb b { color: #21464b; }
.avatar { background: #e2f6ed; color: #237468; }
.mobile-brand { background: transparent; color: #173d46; }
.account-button { border-color: #dcebe3; color: #1d5550; }
.hero {
  background: linear-gradient(115deg, #ffe18a 0%, #ffd46a 48%, #f6bd4b 100%);
  color: #173d46;
  box-shadow: 0 15px 38px #c99a3320;
}
.hero .eyebrow { color: #805a0d; }
.hero .eyebrow span, .live-dot { background: #1e8b78; }
.hero h1, .hero h1 em { color: #173d46; }
.hero-copy > p { color: #45645f; }
.hero-foot { color: #42645d; }
.hero-foot svg { color: #247c70; }
.orbit { border-color: #e4ad3d; }
.orbit-two { border-color: #e8b84f; }
.hero-medal { background: #fffdf5; color: #1b5a55; box-shadow: 0 0 0 13px #ffffff50, 0 20px 55px #986c2140; }
.float-card { color: #1d4b4b; box-shadow: 0 9px 25px #76551c24; }
.float-card svg { color: #d18d10; }
.btn.primary { background: #1d756b; color: #fff; }
.btn.primary:hover { background: #155f57; }
.btn.ghost-light { background: #fff8e8; color: #28514e; border-color: #e9c66f; }
.btn.outline { border-color: #dce9e3; color: #28665d; }
.section-heading h2, .area-heading h2, .panel h3 { color: #1c454a; }
.text-button { color: #238273; }
.stat-card, .panel, .skill-card, .practice-card, .result-card { border-color: #e9eee5; box-shadow: 0 5px 18px #244a4208; }
.stat-icon.teal { background: #ddf6ed; color: #168a75; }
.stat-icon.gold { background: #fff0c7; color: #bd8512; }
.stat-icon.purple { background: #f1e9ff; color: #8260bd; }
.stat-value { color: #1b454a; }
.mini-track span, .result-track span, .mock-progress span { background: #24a18b; }
.skill-icon.reading { background: #ddf6ed; color: #168a75; }
.skill-icon.listening { background: #e3f0ff; color: #3f7db8; }
.skill-icon.writing { background: #fff0c7; color: #b17a0a; }
.skill-icon.speaking { background: #f1e9ff; color: #8260bd; }
.focus-panel { background: linear-gradient(140deg, #e1f7ed, #fff5d9); border-color: #dceee1; }
.focus-panel h3, .focus-stat strong { color: #205a52; }
.focus-panel > p, .focus-stat, .quote { color: #587b70; }
.quote { border-top-color: #cfe7d9; }
.skill-card:hover { border-color: #e8c35f; box-shadow: 0 8px 20px #b88a2415; }
.practice-icon { background: #ddf6ed; color: #168a75; }
.task-label, .resource-kind { color: #b17a0a; }
.prompt-box { background: #f1faf6; border-left-color: #25a18b; color: #31545a; }
.word-option.chosen, .option.chosen { border-color: #28a18c; background: #e9f8f1; color: #205f54; }
.option.chosen > span { background: #218b7b; border-color: #218b7b; }
.answer-box:focus { border-color: #35a18e; box-shadow: 0 0 0 3px #35a18e20; }
.audio-play { background: #e5f7f0; color: #23786b; }
.result-card { border-color: #d9eee1; }
.score-circle, .mock-clock { background: #ddf6ed; color: #167c6c; }
.result-track { background: #eaf1ec; }
.feedback-grid > div { background: #f2faf5; }
.feedback-grid strong { color: #24796c; }
.library-feature {
  background: linear-gradient(115deg, #1d776d, #269a83);
  box-shadow: 0 12px 28px #1d776d20;
}
.library-feature-icon { background: #ffdc79; color: #24514c; }
.library-feature .eyebrow { color: #ffe6a2; }
.resource-card { border-color: #e5eee7; }
.resource-card:hover { border-color: #35aa91; }
.resource-open { color: #218675; }
.note-box, .focus-panel { background-color: #eff9f2; border-color: #dceee2; }
.note-box strong { color: #21675b; }
.mock-intro, .mock-live { border-color: #e7eee6; }
.mock-clock { background: #e2f7ee; color: #16816f; }
.mock-facts span, .mock-facts svg { color: #238675; }
.live-label { color: #238675; }
.mock-meta span { background: #e7f7ef; color: #287b6d; }
.timer { color: #1e4d50; }
.estimate-pill { background: #fff2cc; color: #a5740d; }
.overall-score strong { color: #1d615b; }
.empty-state { color: #218675; }
.empty-state h3 { color: #214b50; }
.footer { border-top-color: #eee8da; }
.footer a { color: #218675; }
.notice { background: #fff4d8; border-color: #f0d58d; color: #795a16; }
.mastery-gate { background: #eaf8f1; color: #2a6258; border-left-color: #f0bf42; }
.teacher-panel { border-color: #e7eee5; }
.teacher-input { border-color: #dcebe3; }
.class-row { border-bottom-color: #e9efe8; }
.class-row .mini-track span { background: #27a18a; }
.camera-prep-note { margin: 18px 0; padding: 16px; border: 1px solid #d9e9df; border-radius: 13px; background: #f0f8f2; color: #315d54; }
.camera-prep-note strong { display: block; font: 800 14px Manrope; color: #1c5149; }
.camera-prep-note p { margin: 8px 0; font-size: 12px; line-height: 1.65; }
.camera-prep-note a { display: inline-flex; align-items: center; gap: 6px; color: #187b6c; font-size: 12px; font-weight: 700; }
.camera-monitor { display: flex; align-items: center; gap: 14px; padding: 12px; margin-bottom: 20px; border: 1px solid #d9e9df; border-radius: 14px; background: #f5faf6; }
.camera-preview-frame { width: 156px; aspect-ratio: 4/3; flex: 0 0 auto; overflow: hidden; border-radius: 10px; background: #102b3a; }
.camera-preview-frame video { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.camera-preview-copy { display: grid; gap: 5px; font-size: 12px; color: #54716a; }
.camera-preview-copy strong { display: flex; align-items: center; gap: 7px; color: #1e6256; }
.camera-preview-copy small { color: #788d86; }
.camera-live-dot { width: 8px; height: 8px; display: inline-block; border-radius: 50%; background: #28a879; box-shadow: 0 0 0 4px #28a87920; }
.integrity-overlay { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 20px; background: #102b3acc; }
.integrity-dialog { width: min(100%, 460px); padding: 28px; border-radius: 18px; background: #fff; box-shadow: 0 24px 80px #102b3a55; text-align: left; }
.integrity-icon { width: 38px; height: 38px; display: grid; place-items: center; margin-bottom: 14px; border-radius: 50%; background: #fff1cf; color: #9a6911; font: 800 22px Manrope; }
.integrity-dialog h2 { margin: 8px 0; color: #183747; font: 800 23px Manrope; }
.integrity-dialog p { color: #5d7076; font-size: 13px; line-height: 1.7; }
.integrity-dialog small { display: block; margin: 12px 0 18px; color: #8a7770; font-size: 11px; }
@media (max-width: 560px) { .camera-monitor { align-items: flex-start; } .camera-preview-frame { width: 112px; } .integrity-dialog { padding: 22px; } }
@media (max-width: 780px) {
  .sidebar { display: none; }
  .mobile-brand { background: transparent; }
  .hero { background: linear-gradient(135deg, #ffe18a, #f8c75c); }
}



/* Profile photo controls */
.avatar-tools { position: relative; display: inline-flex; align-items: center; }
.avatar-picker { cursor: pointer; overflow: hidden; padding: 0; border: 2px solid #ffffff; box-shadow: 0 0 0 1px #dce8e2; }
.avatar-picker img { display: block; width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
.avatar-file-input { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
.avatar-remove { position: absolute; top: -5px; right: -5px; width: 18px; height: 18px; display: grid; place-items: center; padding: 0; border: 1px solid #ffffff; border-radius: 50%; background: #b84c42; color: #ffffff; cursor: pointer; box-shadow: 0 1px 4px #17374733; }
.avatar-preview-backdrop { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 20px; background: rgba(16, 38, 42, .58); }
.avatar-preview-card { width: min(100%, 390px); display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 28px; border: 1px solid #e8e2d4; border-radius: 20px; background: #fffdf8; box-shadow: 0 24px 70px #10262a44; text-align: center; }
.avatar-preview-card h2 { margin: 0; color: #173d46; }
.avatar-preview-card p { margin: 0; color: #667b78; font-size: 13px; line-height: 1.5; }
.avatar-preview-image { width: 156px; height: 156px; object-fit: cover; border-radius: 50%; border: 5px solid #e6f1eb; box-shadow: 0 6px 22px #17374720; }
.avatar-preview-actions { width: 100%; display: flex; justify-content: center; gap: 10px; margin-top: 8px; }
@media (max-width: 600px) {
  .avatar-preview-card { padding: 22px; }
  .avatar-preview-image { width: 132px; height: 132px; }
}


/* Editable account profile */
.account-actions { display:flex; align-items:center; gap:7px; }
.profile-editor-card { width:min(100%,440px); display:flex; flex-direction:column; gap:8px; padding:28px; border:1px solid #e8e2d4; border-radius:20px; background:#fffdf8; box-shadow:0 24px 70px #10262a44; }
.profile-editor-card h2 { margin:0 0 8px; color:#173d46; }
.profile-field-label { margin-top:4px; color:#526d70; font-size:12px; font-weight:800; }
.profile-editor-card .teacher-input { margin:0 0 6px; }
.profile-help { margin:2px 0 8px; color:#718580; font-size:11px; line-height:1.55; }
@media (max-width:780px) { .account-actions { gap:5px; } .account-actions .account-button { padding:7px 8px; font-size:10px; } }

.access-requests-panel { margin:22px 0; }
.access-request-list { display:grid; gap:10px; margin-top:16px; }
.access-request-row { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding:13px 15px; border:1px solid #e7e4d9; border-radius:12px; background:#fff; }
.access-request-row > div:first-child { display:grid; gap:4px; }
.access-request-row > div:first-child span { color:#72817e; font-size:11px; }
.access-status { border-radius:99px; padding:5px 10px; background:#f1eee7; color:#586b68; font-size:11px; font-weight:800; text-transform:capitalize; }
.access-status.pending { background:#fff0cf; color:#8a5a00; }
.access-status.approved { background:#e1f4e9; color:#17643d; }
.access-status.rejected { background:#fbe6e4; color:#a33c35; }
.access-actions { display:flex; gap:7px; }
.access-actions .btn { padding:7px 11px; font-size:11px; }


/* Personal learning goals, score trends and achievement badges */
.achievement-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); gap:10px; margin-top:14px; }
.achievement-item { display:flex; align-items:center; gap:10px; padding:12px; border:1px solid #e4ece5; border-radius:13px; background:#fbfdf9; }
.achievement-item > span { font-size:24px; }
.achievement-item > div { display:grid; gap:3px; flex:1; min-width:0; }
.achievement-item strong { color:#214c48; font-size:12px; }
.achievement-item small { color:#74847d; font-size:10px; line-height:1.4; }
.achievement-item b { font-size:9px; text-transform:uppercase; letter-spacing:.04em; color:#9a9e94; }
.achievement-item.earned { border-color:#cce8d8; background:#eff9f2; }
.achievement-item.earned b { color:#188060; }
.achievement-item.locked { opacity:.68; }
.trend-chart { color:#218675; margin-top:12px; }
.trend-chart svg { display:block; width:100%; height:180px; overflow:visible; }
.trend-chart svg line { stroke:#dce9e1; stroke-width:1.5; }
.trend-labels { display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap; color:#71847c; font-size:10px; }
.trend-labels span { display:grid; gap:3px; }
.trend-labels b { color:#275e55; }
@media(max-width:560px){.achievement-grid{grid-template-columns:1fr}.trend-chart svg{height:140px}}


/* ISOMO learning toolkit */
.learning-toolkit .toolkit-feature{display:flex;justify-content:space-between;align-items:center;gap:24px;background:linear-gradient(120deg,#e8f4ef,#fff8e8);border:1px solid #dcebe3;border-radius:18px;padding:25px;margin:18px 0}
.learning-toolkit .toolkit-feature>div:first-child{max-width:700px}
.learning-toolkit .toolkit-feature h2{font:800 23px Manrope;color:#1e514a;margin:10px 0}
.learning-toolkit .toolkit-feature p,.learning-toolkit .panel p{line-height:1.65;color:#70817c;font-size:12px}
.toolkit-score{min-width:130px;display:grid;text-align:center;color:#315f54}
.toolkit-score strong{font:800 42px Manrope}.toolkit-score span{font-size:10px}
.toolkit-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.toolkit-grid .panel{min-width:0}
.mistake-list{display:grid;gap:10px;max-height:460px;overflow:auto}
.mistake-card{border:1px solid #e1eae5;border-radius:12px;padding:12px;background:#fbfdfb;display:grid;gap:7px}
.mistake-card strong{font-size:12px;color:#24594e}
.mistake-card p{margin:0;color:#344c49}
.mistake-card small{font-size:10px;color:#788782;overflow-wrap:anywhere}
.mistake-card .btn{justify-self:start}
.course-row{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:13px 0;border-bottom:1px solid #e8eeeb}
.course-row>div{min-width:0}.course-row strong{font-size:12px;color:#28564e}.course-row p{margin:5px 0}.course-row a{font-size:11px;color:#147e73}.course-row label{display:flex;align-items:center;gap:6px;font-size:10px;white-space:nowrap}
.setting-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid #edf0ee;font-size:12px}
.setting-row .teacher-input{max-width:190px}
.access-contrast{background:#fff!important;color:#000!important}
.access-contrast .panel,.access-contrast .toolkit-feature{border:2px solid #111!important}
.access-contrast p,.access-contrast small,.access-contrast .eyebrow{color:#222!important}
@media(max-width:760px){.toolkit-grid{grid-template-columns:1fr}.learning-toolkit .toolkit-feature{align-items:flex-start;flex-direction:column}.toolkit-score{display:flex;align-items:center;gap:10px}.course-row{align-items:flex-start;flex-direction:column}}


/* App-wide appearance preference */
.theme-picker { display:inline-flex; align-items:center; gap:6px; color:#71838a; font-size:10px; white-space:nowrap; }
.theme-picker select { border:1px solid #dce6e5; border-radius:8px; padding:7px 24px 7px 9px; background:#fff; color:#294653; font:600 11px 'DM Sans',sans-serif; }
html[data-theme="dark"] { color-scheme:dark; background:#111c24; }
html[data-theme="dark"] body { background:#111c24; color:#e5edf0; }
html[data-theme="dark"] .main { background:#111c24; }
html[data-theme="dark"] .topbar,
html[data-theme="dark"] .panel,
html[data-theme="dark"] .stat-card,
html[data-theme="dark"] .skill-card,
html[data-theme="dark"] .practice-card,
html[data-theme="dark"] .result-card,
html[data-theme="dark"] .resource-strip,
html[data-theme="dark"] .lesson-pathway,
html[data-theme="dark"] .entry-card,
html[data-theme="dark"] .access-request-row,
html[data-theme="dark"] .profile-editor-card,
html[data-theme="dark"] .avatar-preview-card,
html[data-theme="dark"] .integrity-dialog { background:#1b2a35; border-color:#344753; color:#e5edf0; }
html[data-theme="dark"] .topbar { border-bottom-color:#344753; }
html[data-theme="dark"] .breadcrumb b,
html[data-theme="dark"] .section-heading h2,
html[data-theme="dark"] .area-heading h2,
html[data-theme="dark"] .panel h3,
html[data-theme="dark"] .page-intro h1,
html[data-theme="dark"] .practice-head h1,
html[data-theme="dark"] .entry-card h1,
html[data-theme="dark"] .lesson-pathway h2,
html[data-theme="dark"] .profile-editor-card h2,
html[data-theme="dark"] .integrity-dialog h2 { color:#edf4f5; }
html[data-theme="dark"] .page-intro p,
html[data-theme="dark"] .panel p,
html[data-theme="dark"] .stat-label,
html[data-theme="dark"] .stat-note,
html[data-theme="dark"] .skill-meta span,
html[data-theme="dark"] .skill-card > p,
html[data-theme="dark"] .lesson-pathway p,
html[data-theme="dark"] .entry-card > p { color:#a9bac2; }
html[data-theme="dark"] .skill-row,
html[data-theme="dark"] .word-option,
html[data-theme="dark"] .option,
html[data-theme="dark"] .answer-box,
html[data-theme="dark"] .theme-picker select,
html[data-theme="dark"] .teacher-input,
html[data-theme="dark"] .profile-editor-card .teacher-input { background:#14232d; border-color:#3a505c; color:#e5edf0; }
html[data-theme="dark"] .skill-meta strong,
html[data-theme="dark"] .skill-card > strong,
html[data-theme="dark"] .stat-value,
html[data-theme="dark"] .resource-strip strong,
html[data-theme="dark"] .profile-field-label { color:#e5edf0; }
html[data-theme="dark"] .focus-panel,
html[data-theme="dark"] .feedback-grid > div,
html[data-theme="dark"] .prompt-box,
html[data-theme="dark"] .mistake-card,
html[data-theme="dark"] .learning-toolkit .toolkit-feature,
html[data-theme="dark"] .setting-row,
html[data-theme="dark"] .achievement-item { background:#203630; border-color:#3b5b50; color:#e5edf0; }
html[data-theme="dark"] .focus-panel h3,
html[data-theme="dark"] .mistake-card strong,
html[data-theme="dark"] .course-row strong,
html[data-theme="dark"] .achievement-item strong { color:#d7eee4; }
html[data-theme="dark"] .entry-screen { background:radial-gradient(circle at top right,#1d3938,#111c24 58%); }
html[data-theme="dark"] .entry-option { background:#1b2a35; border-color:#344753; color:#e5edf0; }
html[data-theme="dark"] .entry-option span,
html[data-theme="dark"] .entry-card small { color:#a9bac2; }
html[data-theme="dark"] .guest-option { background:#20333b; }
html[data-theme="dark"] .theme-picker { color:#a9bac2; }
html[data-theme="dark"] .theme-picker select { background:#14232d; border-color:#3a505c; color:#e5edf0; }
html[data-theme="dark"] .btn.outline { background:#20333d; border-color:#435864; color:#e5edf0; }
html[data-theme="dark"] .answer-box::placeholder { color:#80939c; }
@media (max-width:780px) { .theme-picker span { display:none; } .top-right { gap:8px; } }


.auth-form { display:flex; flex-direction:column; gap:9px; margin:16px 0; padding:18px; border:1px solid #dbe7df; border-radius:16px; background:rgba(255,255,255,.82); text-align:left; }
.auth-form .teacher-input { width:100%; box-sizing:border-box; min-height:46px; }
.auth-mode-switch { display:grid; grid-template-columns:1fr 1fr; gap:6px; padding:4px; margin-bottom:8px; border-radius:12px; background:#edf3ef; }
.auth-mode-switch button { border:0; border-radius:9px; padding:10px; background:transparent; color:#45605a; font:inherit; font-weight:700; cursor:pointer; }
.auth-mode-switch button.active { background:#fff; color:#126c62; box-shadow:0 1px 5px rgba(20,50,40,.12); }
.auth-form .btn { margin-top:8px; }
html[data-theme="dark"] .auth-form { background:#172832; border-color:#3a505c; }
html[data-theme="dark"] .auth-mode-switch { background:#20333d; }
html[data-theme="dark"] .auth-mode-switch button { color:#c0d0d5; }
html[data-theme="dark"] .auth-mode-switch button.active { background:#314751; color:#fff; }


/* ISOMO Academy visual identity refresh — aligned to the public Academy site */
:root {
  --isomo-ink: #173b45;
  --isomo-deep: #123440;
  --isomo-accent: #e0a83e;
  --isomo-accent-soft: #f8edcf;
  --isomo-teal: #397d78;
  --isomo-muted: #647b7d;
  --isomo-paper: #fbfaf6;
  --isomo-line: #e6e3d9;
  font-family: 'Open Sans', sans-serif;
  color: var(--isomo-ink);
  background: var(--isomo-paper);
}
body { font-family:'Open Sans',sans-serif; background:var(--isomo-paper); color:var(--isomo-ink); }
h1,h2,h3,h4,h5,h6,
.entry-card h1,.brand strong,.section-heading h2,.area-heading h2,
.panel h3,.page-intro h1,.practice-head h1,.practice-card h2,
.lesson-pathway h2,.library-feature h2,.mock-intro h2 {
  font-family:'Montserrat',sans-serif;
  letter-spacing:-.025em;
}
.sidebar { background:var(--isomo-deep); }
.brand-mark,.mobile-brand .brand-mark { background:var(--isomo-accent); color:var(--isomo-deep); }
.nav-item.selected { background:#254d57; }
.nav-item.selected svg,.goal-icon,.hero-foot svg { color:var(--isomo-accent); }
.topbar { background:#fff; border-bottom:1px solid var(--isomo-line); }
.page { max-width:1320px; padding-top:38px; }
.hero { background:var(--isomo-deep); border-radius:4px; box-shadow:0 12px 35px #173b4512; }
.hero .eyebrow,.library-feature .eyebrow { color:#f0c66f; }
.hero h1 em { color:#f0c66f; }
.btn { border-radius:3px; letter-spacing:.015em; }
.btn.primary { background:var(--isomo-accent); color:var(--isomo-deep); }
.btn.primary:hover { background:#efbd5c; }
.btn.outline { border-color:#cbd8d4; color:var(--isomo-ink); }
.stat-card,.panel,.skill-card,.practice-card,.result-card,.resource-strip,
.lesson-pathway,.mock-intro,.resource-card {
  border-color:var(--isomo-line);
  border-radius:4px;
  box-shadow:0 5px 18px rgba(23,59,69,.035);
}
.section-heading h2,.area-heading h2,.panel h3,.page-intro h1,
.practice-head h1,.practice-card h2 { color:var(--isomo-ink); }
.eyebrow.dark,.stat-label,.page-intro p { color:var(--isomo-muted); }
.skill-card,.resource-card { border-radius:4px; }
.skill-card:hover,.resource-card:hover { border-color:#b9c9be; box-shadow:0 10px 24px rgba(23,59,69,.08); }
.skill-card > strong,.skill-meta strong { color:var(--isomo-ink); }
.skill-icon.reading,.stat-icon.teal { background:#e8f1ed; color:#397d78; }
.skill-icon.writing,.stat-icon.gold { background:var(--isomo-accent-soft); color:#946a1d; }
.focus-panel { background:#eef3ee; border-color:#dfe8df; border-radius:4px; }
.focus-panel h3 { color:#234f49; }
.resource-kind,.task-label { color:#9a7027; }
.resource-card strong { color:var(--isomo-ink); }
.entry-screen { background:linear-gradient(135deg,#f7f4eb 0%,#edf3ef 100%); }
.entry-card { border:1px solid var(--isomo-line); border-radius:5px; box-shadow:0 18px 55px rgba(23,59,69,.09); }
.entry-card h1 { color:var(--isomo-ink); }
.entry-option { border-radius:4px; border-color:#d9e3dd; color:var(--isomo-ink); }
.entry-option:hover { border-color:var(--isomo-accent); background:#fbf7ec; }
.entry-option strong { font-family:'Montserrat',sans-serif; }
.teacher-input,.answer-box,.auth-form,.theme-picker select {
  border-radius:4px;
}
.library-feature { background:var(--isomo-deep); border-radius:4px; }
.lesson-pathway,.mock-intro { border-radius:4px; }
@media(max-width:780px) {
  .hero { background:var(--isomo-deep); border-radius:3px; }
  .page { padding-top:22px; }
}
html[data-theme="dark"] body,
html[data-theme="dark"] .main { background:#111e24; }
html[data-theme="dark"] .topbar,
html[data-theme="dark"] .panel,
html[data-theme="dark"] .stat-card,
html[data-theme="dark"] .skill-card,
html[data-theme="dark"] .practice-card,
html[data-theme="dark"] .result-card,
html[data-theme="dark"] .resource-strip,
html[data-theme="dark"] .lesson-pathway,
html[data-theme="dark"] .entry-card { background:#1a2b32; border-color:#344951; }
html[data-theme="dark"] .hero,
html[data-theme="dark"] .library-feature { background:#102f39; }
html[data-theme="dark"] .section-heading h2,
html[data-theme="dark"] .area-heading h2,
html[data-theme="dark"] .panel h3,
html[data-theme="dark"] .page-intro h1,
html[data-theme="dark"] .practice-head h1,
html[data-theme="dark"] .entry-card h1 { color:#edf2ef; }


/* Timed skill checkpoints and private practice evidence */
.checkpoint-backdrop{position:fixed;inset:0;z-index:1200;background:rgba(10,25,31,.76);display:grid;place-items:center;padding:16px;overflow:auto}
.checkpoint-modal{width:min(100%,760px);max-height:92vh;overflow:auto;background:#fffdf8;color:#173b45;border-radius:12px;padding:24px;box-shadow:0 25px 90px rgba(0,0,0,.35)}
.checkpoint-top,.checkpoint-actions,.checkpoint-clock,.submission-review-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
.checkpoint-top>span{display:flex;align-items:center;gap:8px;color:#397d78;font-size:11px;font-weight:800;letter-spacing:.08em}
.checkpoint-modal h2{margin:14px 0 8px;font-size:24px}
.checkpoint-modal>p{font-size:13px;line-height:1.65;color:#657a7c}
.checkpoint-clock,.study-timer{justify-content:flex-start;padding:13px 16px;margin:16px 0;border:1px solid #e6e3d9;background:#f7f5ed;color:#173b45;border-radius:8px}
.checkpoint-clock strong,.study-timer strong{font-size:24px;font-variant-numeric:tabular-nums}
.checkpoint-clock span,.study-timer span{font-size:12px;color:#647b7d}
.checkpoint-questions{display:grid;gap:10px;margin:14px 0}
.checkpoint-questions fieldset{border:1px solid #e6e3d9;border-radius:8px;padding:12px 14px}
.checkpoint-questions legend{font-size:13px;font-weight:800;padding:0 4px}
.checkpoint-questions label{display:flex;gap:8px;align-items:flex-start;padding:6px 0;font-size:12px;line-height:1.45;cursor:pointer}
.checkpoint-actions{padding-top:12px;border-top:1px solid #e6e3d9;font-size:12px;color:#647b7d}
.study-submission-panel{margin:22px 0;border-left:4px solid #e0a83e}
.study-submission-panel h3{margin:8px 0}
.study-submission-panel>p{line-height:1.65}
.study-submission-panel input[type=file]{display:block;width:100%;margin:8px 0 14px;padding:10px;border:1px dashed #bdcbc5;border-radius:7px;font-size:12px}
.study-submission-panel .teacher-input{width:100%;box-sizing:border-box;margin:7px 0 12px}
.study-timer{display:flex;align-items:center;gap:10px}
.submission-review-panel{margin:20px 0}
.submission-review-list{display:grid;gap:12px}
.submission-review-item{display:grid;gap:9px;padding:15px;border:1px solid #e6e3d9;border-radius:9px;background:#fffefa}
.submission-review-heading strong{display:block;color:#173b45}
.submission-review-heading span{display:block;margin-top:4px;font-size:11px;color:#647b7d}
.submission-review-item p{margin:0;font-size:12px;line-height:1.6}
.submission-review-item small{font-size:10px;color:#73827e}
.submission-review-item .teacher-input{width:100%;box-sizing:border-box}
.submission-evidence-link{font-size:12px;font-weight:700;color:#287b70}
html[data-theme="dark"] .checkpoint-modal{background:#1b2a35;color:#e5edf0}
html[data-theme="dark"] .checkpoint-modal>p,html[data-theme="dark"] .checkpoint-clock span,html[data-theme="dark"] .study-timer span{color:#a9bac2}
html[data-theme="dark"] .checkpoint-questions fieldset,html[data-theme="dark"] .checkpoint-clock,html[data-theme="dark"] .study-timer,html[data-theme="dark"] .submission-review-item{background:#14232d;border-color:#3a505c;color:#e5edf0}
html[data-theme="dark"] .submission-review-heading strong{color:#e5edf0}
@media(max-width:600px){.checkpoint-modal{padding:17px}.checkpoint-modal h2{font-size:20px}.checkpoint-actions{align-items:flex-start;flex-direction:column}.study-timer{flex-wrap:wrap}}


/* Adaptive learner experience and previous skill marks */
.adaptive-marks-panel,.adaptive-plan-panel{margin:20px 0;padding:22px}
.adaptive-marks-panel h2,.adaptive-plan-panel h2{margin:7px 0 9px;font-size:21px}
.adaptive-marks-panel>p,.adaptive-plan-panel>p{max-width:780px;font-size:13px;line-height:1.65;color:var(--muted,#667b7d)}
.adaptive-mark-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:18px 0}
.adaptive-mark-field{display:grid;gap:7px;font-size:13px;font-weight:700}
.adaptive-mark-field input{width:100%;min-width:0;box-sizing:border-box;padding:12px;border:1px solid var(--border,#d9e1dd);border-radius:8px;background:var(--surface,#fff);color:inherit;font:inherit}
.adaptive-priority-list{display:grid;gap:12px;margin:18px 0}
.adaptive-priority-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px 14px;align-items:center;padding:12px;border:1px solid var(--border,#e4e9e5);border-radius:8px}
.adaptive-priority-row strong{display:block;font-size:13px}
.adaptive-priority-row small{display:block;margin-top:4px;font-size:11px;color:var(--muted,#667b7d)}
.adaptive-priority-row>span{font-size:12px;font-weight:800;white-space:nowrap}
.adaptive-priority-row .mini-track{grid-column:1/-1}
.adaptive-focus-tag{padding:5px 9px;border-radius:20px;background:#f5e8c8;color:#6c4c13;font-size:10px;font-weight:800}
html[data-theme="dark"] .adaptive-mark-field input{background:#14232d;border-color:#3a505c;color:#e5edf0}
html[data-theme="dark"] .adaptive-priority-row{border-color:#3a505c}
html[data-theme="dark"] .adaptive-focus-tag{background:#493b20;color:#f5d99a}
@media(max-width:760px){.adaptive-mark-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.adaptive-marks-panel,.adaptive-plan-panel{padding:16px}}


/* First-login official DET baseline form */
.det-baseline-backdrop{z-index:1200;overflow-y:auto;align-items:flex-start;padding:22px 14px}
.det-baseline-card{width:min(760px,100%);max-height:calc(100vh - 44px);overflow-y:auto;margin:auto}
.det-baseline-card h3{margin:18px 0 8px;font-size:14px;color:var(--ink,#173b45)}
.det-baseline-card .adaptive-mark-grid{margin:10px 0 16px}
.det-baseline-card .profile-field-label{display:block;margin:12px 0 7px}
@media(max-width:600px){.det-baseline-backdrop{padding:10px}.det-baseline-card{max-height:calc(100vh - 20px);padding:18px}.det-baseline-card .adaptive-mark-grid{gap:9px}}


/* ISOMO interactive AI tutor and adaptive study planner */
.ai-coach-layout{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(250px,.8fr);gap:18px;align-items:start}
.ai-coach-main{min-width:0}.ai-coach-main .panel-head h3{display:flex;align-items:center;gap:8px}
.ai-chat-messages{display:grid;gap:13px;min-height:300px;max-height:560px;overflow:auto;padding:12px 3px}
.ai-chat-message{display:flex;gap:9px;align-items:flex-start;max-width:94%}
.ai-chat-message.user{margin-left:auto;flex-direction:row-reverse}
.ai-chat-avatar{width:30px;height:30px;flex:0 0 30px;display:grid;place-items:center;border-radius:50%;background:#eaf3ee;color:#245c50;font-size:10px;font-weight:800}
.ai-chat-message.user .ai-chat-avatar{background:#f7edda;color:#805b1c}
.ai-chat-bubble{padding:12px 14px;border-radius:10px;background:#f5f8f5;color:#27433e;font-size:13px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}
.ai-chat-message.user .ai-chat-bubble{background:#eaf2f7;color:#234454}
.ai-speak{display:flex;align-items:center;gap:5px;border:0;background:transparent;color:#397d78;font-size:10px;font-weight:800;padding:8px 0 0;cursor:pointer}
.ai-starter-prompts{display:flex;gap:7px;flex-wrap:wrap;margin:12px 0}
.ai-starter-prompts button,.ai-quick-links button{display:flex;align-items:center;gap:7px;border:1px solid var(--isomo-line);background:#fff;color:var(--isomo-ink);border-radius:7px;padding:8px 10px;font-size:11px;font-weight:600;cursor:pointer}
.ai-chat-compose{display:flex;gap:9px;align-items:flex-end;border:1px solid var(--isomo-line);border-radius:9px;padding:9px;background:#fff}
.ai-chat-compose textarea{flex:1;min-width:0;resize:vertical;border:0;outline:0;font:13px inherit;color:var(--isomo-ink);background:transparent}
.ai-chat-compose .btn{white-space:nowrap}
.ai-coach-disclaimer{display:block;color:#77847f;font-size:10px;line-height:1.5;margin-top:12px}
.ai-coach-side{display:grid;gap:14px}.ai-coach-side h3{margin:8px 0;font-size:16px}.ai-coach-side p{font-size:12px;line-height:1.6;color:#71817b}
.ai-quick-links{display:grid;gap:8px}.ai-quick-links button{width:100%;text-align:left}
.ai-plan-content{white-space:pre-wrap;overflow-wrap:anywhere;background:#f7f8f3;border:1px solid var(--isomo-line);border-radius:9px;padding:15px;margin-top:13px;font-size:12px;line-height:1.75;color:#28443d}
.ai-coach-side .btn{margin-top:8px}
html[data-theme="dark"] .ai-chat-bubble,html[data-theme="dark"] .ai-plan-content{background:#203630;border-color:#3b5b50;color:#e5edf0}
html[data-theme="dark"] .ai-chat-message.user .ai-chat-bubble{background:#203442;color:#e5edf0}
html[data-theme="dark"] .ai-starter-prompts button,html[data-theme="dark"] .ai-quick-links button,html[data-theme="dark"] .ai-chat-compose{background:#14232d;border-color:#3a505c;color:#e5edf0}
html[data-theme="dark"] .ai-chat-compose textarea{color:#e5edf0}
@media(max-width:900px){.ai-coach-layout{grid-template-columns:1fr}}
@media(max-width:600px){.ai-chat-compose{align-items:stretch;flex-direction:column}.ai-chat-compose .btn{align-self:flex-end}.ai-coach-main .panel-head{align-items:flex-start;flex-direction:column}}


/* Free external AI learning desk */
.ai-free-banner{display:flex;gap:13px;align-items:flex-start;padding:16px 18px;margin:0 0 18px;border:1px solid #cfe2d8;border-radius:14px;background:#eff8f2;color:#24483e}
.ai-free-banner-icon{display:grid;place-items:center;flex:0 0 38px;height:38px;border-radius:11px;background:#dcefe3;color:#22664c}
.ai-free-banner strong{font-size:14px}.ai-free-banner p{margin:5px 0 0;font-size:12px;line-height:1.6;color:#567066}
.ai-free-layout{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(250px,.8fr);gap:16px;align-items:start}
.ai-free-main{min-width:0}.ai-free-main .panel-head h3,.ai-edge-panel h3,.ai-prompt-panel .panel-head h3{display:flex;align-items:center;gap:8px}
.ai-free-pill{font-size:10px;font-weight:800;padding:7px 10px;border-radius:20px;background:#edf4f0;color:#356252;white-space:nowrap}
.ai-provider-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.ai-provider-card{display:flex;align-items:flex-start;gap:10px;text-align:left;padding:12px;border:1px solid var(--isomo-line);border-radius:12px;background:var(--panel,#fff);color:inherit;cursor:pointer;min-width:0}
.ai-provider-card.selected{border:2px solid #2c8065;background:#f2faf5;padding:11px}
.ai-provider-symbol{display:grid;place-items:center;flex:0 0 32px;height:32px;border-radius:10px;background:#edf3ef;color:#28644f;font-size:19px;font-weight:800}
.ai-provider-copy{display:grid;gap:3px;min-width:0}.ai-provider-copy strong{font-size:13px}.ai-provider-copy small{font-size:10px;color:#477360;font-weight:800}.ai-provider-copy span{font-size:10px;line-height:1.5;color:#77847f}
.ai-provider-check{margin-left:auto;flex:0 0 auto;color:#247653}
.ai-provider-action{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:15px;padding-top:14px;border-top:1px solid var(--isomo-line)}
.ai-provider-action strong{font-size:13px}.ai-provider-action p{font-size:11px;color:#75847d;line-height:1.5;margin:4px 0 0}.ai-provider-action .btn{white-space:nowrap}
.ai-edge-panel h3{font-size:16px;margin:8px 0}.ai-edge-panel p{font-size:12px;line-height:1.65;color:#71817b}.ai-edge-readaloud-note{display:block;color:#477360;font-size:11px;line-height:1.6;margin-top:10px}
.ai-edge-tip{display:grid;gap:6px;padding:12px;margin-top:14px;background:#f2f6f4;border-radius:10px}.ai-edge-tip strong{font-size:12px}.ai-edge-tip span{font-size:11px;line-height:1.5;color:#71817b}.ai-edge-tip a{font-size:11px;font-weight:800;color:#28745b;display:flex;gap:5px;align-items:center}
.ai-prompt-panel,.ai-local-practice{margin-top:16px}.ai-prompt-intro,.ai-local-practice p{font-size:12px;line-height:1.6;color:#71817b}
.ai-task-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:14px 0}
.ai-task-button{display:flex;align-items:center;gap:7px;text-align:left;padding:11px;border:1px solid var(--isomo-line);border-radius:10px;background:transparent;color:inherit;font-size:11px;cursor:pointer}
.ai-task-button span{flex:1}.ai-task-button.selected{border:2px solid #2c8065;background:#f2faf5;padding:10px;color:#245e4b}
.ai-prompt-label{display:block;font-size:11px;font-weight:800;margin:12px 0 7px}.ai-prompt-textarea{width:100%;resize:vertical;border:1px solid var(--isomo-line);border-radius:10px;padding:12px;background:var(--panel,#fff);color:inherit;font:inherit;font-size:12px;line-height:1.6}
.ai-prompt-preview{margin-top:13px;padding:13px;border:1px solid var(--isomo-line);border-radius:10px;background:#f8faf7}.ai-prompt-preview p{font-size:11px;line-height:1.65;white-space:pre-wrap;color:#4e655c;max-height:190px;overflow:auto;margin:8px 0 0}
.ai-prompt-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:12px}
.ai-local-practice h3{margin:7px 0;font-size:16px}
html[data-theme="dark"] .ai-free-banner{background:#1d352d;border-color:#3b5d4e;color:#e2f2e9}
html[data-theme="dark"] .ai-free-banner p,html[data-theme="dark"] .ai-provider-copy span,html[data-theme="dark"] .ai-provider-action p,html[data-theme="dark"] .ai-edge-panel p,html[data-theme="dark"] .ai-edge-tip span,html[data-theme="dark"] .ai-prompt-intro,html[data-theme="dark"] .ai-local-practice p{color:#c0d1c9}
html[data-theme="dark"] .ai-provider-card,html[data-theme="dark"] .ai-prompt-textarea{background:#14232d;color:#e5edf0;border-color:#3a505c}
html[data-theme="dark"] .ai-provider-card.selected,html[data-theme="dark"] .ai-task-button.selected{background:#203a31;border-color:#4d9678}
html[data-theme="dark"] .ai-edge-tip,html[data-theme="dark"] .ai-prompt-preview{background:#1c302a;border-color:#3b5b50}
html[data-theme="dark"] .ai-prompt-preview p{color:#d0e0d8}
@media(max-width:900px){.ai-free-layout{grid-template-columns:1fr}}
@media(max-width:640px){.ai-provider-grid{grid-template-columns:1fr}.ai-task-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.ai-provider-action{align-items:stretch;flex-direction:column}.ai-provider-action .btn{align-self:flex-start}}


.ai-study-profile{background:var(--panel,#fff);border:1px solid var(--isomo-line);border-radius:14px;padding:17px 19px;margin:0 0 17px}
.ai-study-profile-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.ai-study-profile-head h3{display:flex;align-items:center;gap:8px;font:800 16px Manrope;color:var(--text,#203849);margin:6px 0}
.ai-profile-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:13px}
.ai-profile-fields label{display:grid;gap:6px;font-size:10px;font-weight:800;color:var(--muted,#75847d)}
.ai-profile-fields select{width:100%;padding:10px;border:1px solid var(--isomo-line);border-radius:9px;background:var(--panel,#fff);color:inherit;font:inherit;font-size:12px}
.ai-score-context{margin-top:13px;padding:13px;border-radius:10px;background:#f5f8f6}
.ai-score-context strong{font-size:11px;color:#315e50}.ai-score-context p{font-size:11px;line-height:1.6;color:#64766d;margin:5px 0 10px}.ai-score-context small{font-size:10px;line-height:1.5;color:#84938b}
.ai-prompt-panel .panel-head{gap:10px}
.ai-prompt-panel .panel-head .ai-free-pill{display:flex;align-items:center;gap:5px}
html[data-theme="dark"] .ai-study-profile{background:#14232d;border-color:#3a505c}
html[data-theme="dark"] .ai-study-profile-head h3{color:#e5edf0}
html[data-theme="dark"] .ai-profile-fields select{background:#14232d;color:#e5edf0;border-color:#3a505c}
html[data-theme="dark"] .ai-score-context{background:#1c302a}
html[data-theme="dark"] .ai-score-context p,html[data-theme="dark"] .ai-score-context small{color:#c0d1c9}
@media(max-width:640px){.ai-profile-fields{grid-template-columns:1fr}.ai-study-profile-head{align-items:flex-start;flex-direction:column}}


/* External DET question-source panel */
.source-question-panel{margin:18px 0;padding:16px 18px;border:1px solid var(--line,#dce5e3);border-radius:14px;background:rgba(57,125,120,.055)}
.source-question-panel>strong{display:block;font-size:14px;color:var(--ink,#173b45)}
.source-question-panel p{font-size:13px;line-height:1.55;margin:6px 0 12px;color:var(--muted,#647579)}
.source-question-links{display:flex;flex-wrap:wrap;gap:8px}
.source-question-links a{display:inline-flex;align-items:center;padding:8px 11px;border:1px solid var(--line,#dce5e3);border-radius:9px;color:var(--teal,#397d78);font-size:12px;font-weight:650;text-decoration:none;background:var(--surface,#fff)}
.source-question-links a:hover{text-decoration:underline}


/* In-app source attribution for published DET sample questions */
.question-source-note{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0 16px;padding:9px 12px;border-left:3px solid var(--gold,#e0a83e);border-radius:7px;background:rgba(224,168,62,.09);color:var(--muted,#647579);font-size:12px;line-height:1.45}
.question-source-note span{font-weight:600}

/* In-app learning library */
.internal-resource-card{appearance:none;text-align:left;font:inherit;color:inherit;cursor:pointer;width:100%;min-height:180px}
.internal-resource-card .resource-open{display:flex;align-items:center;gap:7px}
.internal-lesson-view{margin-top:22px;padding:clamp(18px,3vw,30px);scroll-margin-top:24px}
.internal-lesson-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:18px}
.internal-lesson-heading h2{margin:5px 0 0;color:var(--ink,#173b45)}
.internal-lesson-section{padding:18px 0;border-top:1px solid var(--line,#dce5e3)}
.internal-lesson-section h3{margin:0 0 9px;color:var(--ink,#173b45);font-size:16px}
.internal-lesson-section p{white-space:pre-line;line-height:1.72;color:var(--text,#40565a);margin:8px 0}
.internal-lesson-section ul{padding-left:22px;margin:10px 0}
.internal-lesson-section li{padding:4px 0;line-height:1.6;color:var(--text,#40565a)}
.internal-source-note{margin:18px 0;padding:14px 16px;border-left:3px solid var(--gold,#e0a83e);background:rgba(224,168,62,.09);border-radius:8px}
.internal-source-note p{margin:5px 0 0;line-height:1.6;font-size:13px;color:var(--muted,#647579)}
@media(max-width:600px){.internal-lesson-heading{flex-direction:column}.internal-lesson-heading .btn{width:100%}.internal-resource-card{min-height:unset}}

/* Keep each opened lesson immediately beneath its selected resource card. */
.internal-lesson-inline{grid-column:1 / -1;width:100%;scroll-margin-top:24px}

/* Rwanda-based visual worked examples in the ISOMO learning library */
.internal-lesson-image{margin:18px 0 24px;padding:0;overflow:hidden;border-radius:14px;background:var(--surface,#f4f6f4);border:1px solid var(--line,#dce5e3)}
.internal-lesson-image img{display:block;width:100%;max-height:520px;object-fit:cover}
.internal-lesson-image figcaption{padding:12px 15px;font-size:13px;line-height:1.55;color:var(--muted,#647579)}
.internal-lesson-image figcaption span{display:block;margin-top:4px;font-size:12px}
.internal-lesson-image figcaption a{color:var(--ink,#173b45);text-decoration:underline}

.lesson-completion-panel{margin:20px 0;padding:18px;border:1px solid var(--line,#dce5e3);border-radius:14px;background:var(--surface,#f4f7f5)}
.lesson-completion-panel>p{margin:0 0 12px;line-height:1.55}
.lesson-completion-panel .lesson-complete-message{display:flex;align-items:center;gap:8px;font-weight:650}
.lesson-next-step{font-size:13px;color:var(--muted,#647579);margin-top:10px!important}

.internal-lesson-image.isomo-brand-image{background:#173b45;padding:22px}
.internal-lesson-image.isomo-brand-image img{object-fit:contain;max-height:230px;padding:12px}
.internal-lesson-image.isomo-brand-image figcaption{color:#f5f3eb}
.internal-lesson-image.isomo-brand-image figcaption a{color:#fff}

.app-exit-overlay{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(5,20,25,.68);backdrop-filter:blur(5px)}
.app-exit-dialog{width:min(100%,420px);padding:28px;border-radius:22px;background:var(--panel,#fff);color:var(--text,#173b45);box-shadow:0 24px 80px rgba(0,0,0,.28);text-align:center}
.app-exit-icon{width:54px;height:54px;margin:0 auto 14px;border-radius:17px;display:grid;place-items:center;background:rgba(57,125,120,.13);color:#397d78}
.app-exit-dialog h2{font-size:1.35rem;line-height:1.25;margin:0 0 10px}
.app-exit-dialog p{font-size:.94rem;line-height:1.55;margin:0 0 20px;color:var(--muted,#64777b)}
.app-exit-dialog .btn{margin-top:9px;display:flex;align-items:center;justify-content:center;gap:8px}
.app-exit-leave{margin:17px 0 0;padding:8px 12px;border:0;background:transparent;color:var(--muted,#64777b);font:inherit;text-decoration:underline;cursor:pointer}
@media(max-width:640px){.app-exit-dialog{padding:24px 20px;border-radius:20px}.app-exit-dialog h2{font-size:1.22rem}}

/* Always provide an in-app exit control because Android may close a standalone PWA without dispatching popstate. */
.mobile-exit-button{display:inline-flex;align-items:center;gap:6px;margin-right:10px;padding:8px 11px!important}
@media(min-width:641px){.mobile-exit-button{display:none}}
@media(max-width:640px){.breadcrumb{display:flex;align-items:center;flex-wrap:wrap;gap:4px}.mobile-exit-button{margin-right:5px}.breadcrumb>b{max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}

/* ISOMO scholar motivation, reward milestones and word-builder arcade */
.motivation-hub{margin:12px 0 22px;padding:clamp(16px,2.5vw,24px);border-radius:20px;background:linear-gradient(125deg,#123b45,#236e70 58%,#d39a37);color:#fff;box-shadow:0 14px 34px rgba(18,59,69,.17);overflow:hidden}.motivation-head{display:flex;justify-content:space-between;align-items:flex-start;gap:15px;flex-wrap:wrap}.motivation-head h2{margin:5px 0 8px;font-size:clamp(20px,3vw,28px);color:#fff}.motivation-head p{margin:0;max-width:680px;color:#e7f4ed;font-size:13px;line-height:1.6}.motivation-kicker{font-size:10px;letter-spacing:1.4px;font-weight:900;color:#ffdf9a}.motivation-stats{display:flex;gap:9px;flex-wrap:wrap;margin:17px 0}.motivation-stat{min-width:100px;padding:11px 14px;border:1px solid #ffffff45;border-radius:13px;background:#ffffff18}.motivation-stat strong{display:block;font-size:23px;color:#fff}.motivation-stat span{font-size:10px;color:#e4f2ed}.motivation-rewards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:14px 0}.motivation-reward{padding:12px 8px;text-align:center;border:1px solid #ffffff42;border-radius:13px;background:#ffffff13;opacity:.78}.motivation-reward.earned{background:#fff2cb;color:#654714;border-color:#ffe3a0;opacity:1;box-shadow:0 5px 16px #142f3340}.motivation-reward span{display:block;font-size:23px}.motivation-reward strong{display:block;font-size:11px;margin:5px 0 2px}.motivation-reward small{font-size:9px}.motivation-invite{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 14px;border-radius:13px;background:#092f36a8}.motivation-invite p{margin:3px 0 0;font-size:11px;color:#d7e8e3}.motivation-invite .btn{background:#ffe3a0;color:#4c3b1c;border:0}.word-arcade{margin:22px 0 0;padding:18px;border-radius:17px;background:#fff;color:#203849}.word-arcade-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.word-arcade h3{margin:4px 0;color:#173b45}.word-arcade p{font-size:12px;line-height:1.5;color:#627477}.word-arcade-controls{display:flex;gap:7px;flex-wrap:wrap}.word-arcade-controls button{display:flex;align-items:center;gap:5px;border:1px solid #dbe6e0;border-radius:9px;background:#f6faf6;color:#31554d;padding:8px 10px;font-size:11px;font-weight:800;cursor:pointer}.word-tiles{display:flex;justify-content:center;gap:7px;flex-wrap:wrap;margin:20px 0 13px;min-height:58px}.word-tile{width:clamp(36px,7vw,52px);height:clamp(42px,8vw,58px);border:0;border-radius:12px;background:linear-gradient(145deg,#ffd66e,#f5a94b);color:#4b3718;font-size:21px;font-weight:900;box-shadow:0 4px 0 #c77f35;cursor:pointer}.word-tile.used{opacity:.25;transform:translateY(3px);box-shadow:none}.word-answer{min-height:48px;display:flex;align-items:center;justify-content:center;padding:9px;border:2px dashed #c7d8d0;border-radius:12px;background:#f6faf7;font-size:22px;font-weight:900;letter-spacing:2px;color:#225b4c}.word-feedback{text-align:center;min-height:25px;font-weight:800;color:#28745b;font-size:12px}.word-game-actions{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}.word-game-actions .btn{min-width:120px}.word-game-progress{display:flex;justify-content:space-between;gap:10px;font-size:10px;color:#72847d}.word-game-stars{color:#d28b18;font-weight:900}.word-arcade .word-game-actions .btn.primary{background:#287d70}.word-arcade .word-game-actions .btn.outline{border-color:#cbdcd4;color:#31554d}.motivation-toast{margin-top:10px;padding:10px 12px;border-radius:10px;background:#fff4d5;color:#604817;font-size:12px;font-weight:700}@media(max-width:620px){.motivation-rewards{grid-template-columns:repeat(2,minmax(0,1fr))}.motivation-invite{align-items:flex-start;flex-direction:column}.motivation-invite .btn{width:100%}.word-arcade{padding:14px}}

/* Dedicated ISOMO word arcade, level ladder and game rewards */
.arcade-scroll-launch,.arcade-launch{width:100%;display:flex;align-items:center;gap:17px;text-align:left;margin:25px 0 8px;padding:19px 22px;border:1px solid #d5e6df;border-radius:18px;background:linear-gradient(110deg,#153e4a,#277b70 68%,#d3a34b);color:#fff;box-shadow:0 12px 30px #183e4a18}.arcade-scroll-launch strong,.arcade-launch strong{display:block;font-size:17px;margin:4px 0}.arcade-scroll-launch small,.arcade-launch small{font-size:9px;letter-spacing:1.3px;color:#ffe5a6;font-weight:900}.arcade-scroll-launch em,.arcade-launch em{display:block;font-style:normal;font-size:11px;color:#e4f0eb}.arcade-launch-icon{width:54px;height:54px;flex:0 0 54px;display:grid;place-items:center;border-radius:16px;background:#ffdf91;color:#234653}.arcade-launch-arrow{margin-left:auto;font-size:26px}.arcade-page{max-width:1200px}.arcade-top{display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin-bottom:20px}.arcade-top>div:nth-child(2){flex:1;min-width:220px}.arcade-top h1{margin:5px 0;font:800 clamp(25px,4vw,36px) Manrope;color:#173b45}.arcade-top p{margin:4px 0;color:var(--muted);font-size:12px}.arcade-top>div:nth-child(2)>span,.arcade-panel-head>div>span,.arcade-study>div>span{font-size:9px;font-weight:900;letter-spacing:1.4px;color:#b17b27}.arcade-wallet{display:flex;gap:8px;flex-wrap:wrap}.arcade-wallet span{display:flex;align-items:center;gap:5px;padding:9px 11px;border-radius:10px;background:#fff;border:1px solid #e1e9e5;font-size:11px;font-weight:800;color:#365d54}.arcade-panel{background:#fff;border:1px solid #e3eae7;border-radius:17px;padding:20px;margin-bottom:17px;box-shadow:0 5px 18px #163a4508}.arcade-panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.arcade-panel h2{margin:5px 0;color:#173b45;font:800 20px Manrope}.arcade-panel h3{display:flex;align-items:center;gap:8px;color:#173b45}.arcade-panel p{font-size:12px;line-height:1.6;color:#6a7c7c}.arcade-levels{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:7px;margin:17px 0 10px}.arcade-level{display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 3px;border:1px solid #dfe9e4;border-radius:10px;background:#f7faf8;color:#36584e}.arcade-level.active{background:linear-gradient(150deg,#194b55,#287c70);border-color:#194b55;color:#fff;box-shadow:0 4px 12px #1a4d5430}.arcade-level small{font-size:8px;font-weight:900}.arcade-level strong{font-size:20px}.arcade-level span{font-size:8px;text-align:center}.arcade-level-note,.arcade-disclaimer{font-size:10px!important;color:#7d8b88!important}.arcade-layout{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(260px,.8fr);gap:16px}.arcade-controls{display:flex;gap:7px}.arcade-controls button{display:flex;align-items:center;gap:5px;border:1px solid #dfe8e3;border-radius:9px;background:#f5faf7;color:#315c51;padding:8px 10px;font-size:11px;font-weight:800}.arcade-controls svg{width:16px;height:16px}.arcade-volume{display:flex;align-items:center;gap:12px;margin:17px 0;font-size:9px;font-weight:900;color:#647b72}.arcade-volume input{flex:1;accent-color:#277d70}.arcade-volume b{font-size:11px;color:#214e46}.arcade-tiles{display:grid;grid-template-columns:repeat(4,minmax(54px,68px));grid-auto-rows:58px;justify-content:center;align-content:center;gap:10px;margin:23px auto 15px;min-height:150px;max-width:360px;padding:18px;border-radius:24px;background:radial-gradient(circle at 50% 30%,#f9fcfa,#e9f2ed);border:1px solid #dce9e1;touch-action:none;user-select:none;-webkit-user-select:none}.arcade-tiles button{width:100%;height:100%;border:0;border-radius:12px;background:linear-gradient(145deg,#ffe17f,#f1a13e);color:#493313;font-size:clamp(18px,3vw,24px);font-weight:900;box-shadow:0 5px 0 #c67e31;cursor:pointer}.arcade-tiles button.picked{opacity:.42;box-shadow:0 0 0 3px #267c70;transform:scale(.94)}.arcade-answer{min-height:52px;display:grid;place-items:center;border:2px dashed #cbded4;border-radius:12px;background:#f6faf7;color:#225d4d;font-size:22px;font-weight:900;letter-spacing:3px}.arcade-feedback{text-align:center;min-height:34px;margin:12px 0;color:#28745b;font-size:12px;font-weight:800}.arcade-game-actions{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}.arcade-scoreline{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:18px;padding-top:12px;border-top:1px solid #e9efec;font-size:11px;color:#536e65}.arcade-side{align-self:start}.arcade-side h3{font-size:15px;margin:3px 0 12px}.arcade-wallet-row{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #edf1ef;font-size:11px;color:#62756d}.arcade-wallet-row b{color:#245b4d}.arcade-side hr{border:0;border-top:1px solid #e9efec;margin:18px 0}.arcade-side .btn.full{width:100%;margin:5px 0}.arcade-join{display:flex;gap:7px;margin:10px 0}.arcade-join input{min-width:0;flex:1;border:1px solid #dce6e1;border-radius:9px;padding:10px;font-size:12px;text-transform:uppercase}.arcade-room{margin-top:12px;padding:13px;border-radius:12px;background:#f4f8f5}.arcade-room>p{margin:5px 0}.arcade-study{display:flex;justify-content:space-between;align-items:center;gap:18px;flex-wrap:wrap;background:linear-gradient(115deg,#f7f6ee,#fff)}.arcade-study>div:first-child{flex:1;min-width:240px}.arcade-weak{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;color:#60756c}.arcade-study-timer{display:flex;flex-direction:column;align-items:center;gap:7px;padding:14px 22px;border:1px solid #e6e5d7;border-radius:13px;background:#fff}.arcade-study-timer strong{font:800 27px Manrope;color:#1d6657;font-variant-numeric:tabular-nums}.arcade-study-timer span{font-size:8px;font-weight:900;letter-spacing:1px;color:#7b887e}.golden-shield{display:flex;flex-direction:column;align-items:center;gap:5px;margin-top:13px;padding:17px 10px;border:2px solid #d4a63e;border-radius:13px;background:linear-gradient(145deg,#fff5c9,#e6b94f);color:#775015;text-align:center;box-shadow:0 5px 16px #b47d2528}.golden-shield strong{font:900 15px Manrope;letter-spacing:1.2px}.golden-shield span{font-size:8px;font-weight:900;letter-spacing:1px}@media(max-width:850px){.arcade-layout{grid-template-columns:1fr}.arcade-levels{grid-template-columns:repeat(5,minmax(0,1fr))}}@media(max-width:560px){.arcade-top{align-items:flex-start}.arcade-wallet{width:100%}.arcade-panel{padding:15px}.arcade-scroll-launch,.arcade-launch{padding:15px;gap:11px}.arcade-launch-icon{width:45px;height:45px;flex-basis:45px}.arcade-scroll-launch strong,.arcade-launch strong{font-size:14px}.arcade-levels{gap:5px}.arcade-level{padding:8px 1px}.arcade-level span{font-size:7px}.arcade-study-timer{width:100%}}


/* Daily welcome and streak popup: tap anywhere to dismiss */
.motivation-popup-backdrop{position:fixed;inset:0;z-index:12000;display:grid;place-items:center;padding:18px;background:rgba(5,22,28,.66);backdrop-filter:blur(5px);animation:motivationFadeIn .22s ease-out}
.motivation-popup{position:relative;width:min(680px,100%);max-height:min(88vh,850px);overflow:auto;padding:clamp(20px,4vw,32px);border:1px solid #ffffff75;border-radius:24px;background:linear-gradient(145deg,#123b45 0%,#236e70 62%,#d39a37 150%);color:#fff;box-shadow:0 24px 80px #061c26a8;animation:motivationPopIn .25s ease-out}
.motivation-popup h2{margin:8px 38px 8px 0;color:#fff;font:800 clamp(23px,4vw,31px) Manrope,sans-serif}
.motivation-popup-message{margin:0 0 18px;color:#e7f4ed;font-size:13px;line-height:1.65}
.motivation-popup-close{position:absolute;right:14px;top:14px;width:36px;height:36px;display:grid;place-items:center;border:1px solid #ffffff65;border-radius:50%;background:#ffffff20;color:#fff;cursor:pointer}
.motivation-popup-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:16px 0 20px}
.motivation-popup-stats .motivation-stat{min-width:0;padding:11px 8px;text-align:center;border:1px solid #ffffff42;border-radius:12px;background:#ffffff18}
.motivation-popup-stats .motivation-stat strong{font-size:22px;color:#fff}
.motivation-popup-stats .motivation-stat span{font-size:10px;color:#e4f2ed}
.motivation-popup .motivation-rewards{margin:10px 0 15px}
.motivation-popup .motivation-reward{border-color:#ffffff55;background:#ffffff18;color:#fff}
.motivation-popup .motivation-reward small{color:inherit}
.motivation-popup .motivation-reward.earned{background:#fff2cb;color:#654714;border-color:#ffe3a0}
.motivation-popup .motivation-invite{margin-top:12px;background:#092f36a8}
.motivation-popup .motivation-invite p{color:#d7e8e3}
.motivation-popup .motivation-invite .btn{background:#ffe3a0;color:#4c3b1c;border:0}
.motivation-popup-hint{margin-top:16px;text-align:center;color:#fff1c9;font-size:10px;font-weight:800;letter-spacing:.5px}
@keyframes motivationFadeIn{from{opacity:0}to{opacity:1}}
@keyframes motivationPopIn{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
@media(max-width:560px){.motivation-popup{padding:20px 15px;border-radius:19px}.motivation-popup-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.motivation-popup .motivation-rewards{grid-template-columns:repeat(2,minmax(0,1fr))}.motivation-popup .motivation-invite{flex-direction:column;align-items:stretch}.motivation-popup .motivation-invite .btn{width:100%}}


/* Uploaded ISOMO Word Arcade reference artwork */


/* Endless Word Arcade progression and TalkDrill-inspired game controls */
.arcade-infinite-controls{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin:12px 0 4px;padding:12px;border-radius:12px;background:#f4f8f5}
.arcade-infinite-controls label{display:flex;align-items:center;gap:8px;font-size:11px;font-weight:800;color:#35594e}
.arcade-infinite-controls input{width:125px;padding:8px 9px;border:1px solid #d6e3dc;border-radius:8px;background:#fff;color:#234b42}
.arcade-infinite-controls span{font-size:10px;color:#668078}
@media(max-width:560px){.arcade-infinite-controls{align-items:stretch}.arcade-infinite-controls label{width:100%;justify-content:space-between}.arcade-infinite-controls input{flex:1;min-width:0}.arcade-infinite-controls .btn{flex:1}}

.arcade-mode-panel{margin:18px 0}.arcade-mode-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:14px 0}.arcade-mode-options button{display:flex;flex-direction:column;gap:7px;text-align:left;padding:16px;border:1px solid var(--border,#ddd);border-radius:14px;background:var(--card,#fff);color:inherit}.arcade-mode-options button.active,.arcade-difficulty button.active{outline:2px solid var(--primary,#8b5cf6)}.arcade-mode-options span{font-size:.88rem;opacity:.8}.arcade-difficulty{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 16px}.arcade-difficulty button{padding:8px 13px;border:1px solid var(--border,#ddd);border-radius:999px;background:transparent;color:inherit}.arcade-live-stats{font-weight:700}.arcade-review{margin-top:16px}.arcade-review>div{padding:14px;border-radius:12px;background:var(--card,#fff)}@media(max-width:600px){.arcade-mode-options{grid-template-columns:1fr}}

.arcade-tiles{touch-action:none;user-select:none;-webkit-user-select:none}.arcade-tiles button{touch-action:none;user-select:none;-webkit-user-select:none}.arcade-swipe-help{text-align:center;font-size:11px!important;font-weight:700;color:#397064!important;margin:14px 0 -12px}.arcade-champion-mark{font-size:58px;line-height:1.1}

.arcade-tiles button{touch-action:none;user-select:none;-webkit-user-select:none;cursor:crosshair;border-radius:50%;background:linear-gradient(145deg,#fff0b0,#e8a03e);box-shadow:0 5px 0 #bd7a2c,0 7px 14px #173b4518}.arcade-swipe-help{max-width:520px;margin:14px auto -12px;text-align:center;font-size:11px!important;font-weight:700;color:#397064!important}.arcade-answer{min-height:58px;border-style:solid;letter-spacing:5px}.arcade-feedback{transition:all .2s ease;font-weight:900}.arcade-game .arcade-feedback{min-height:38px;font-size:14px}@media(max-width:560px){.arcade-tiles{grid-template-columns:repeat(4,minmax(48px,62px));grid-auto-rows:54px;gap:9px;padding:14px;min-height:135px}}


/* Primary destination navigation */
.primary-module-nav{position:relative;z-index:8;display:flex;align-items:stretch;justify-content:center;gap:10px;padding:12px clamp(16px,4vw,48px);background:var(--surface,#fff);border-bottom:1px solid var(--line,#e4e9ed);box-shadow:0 5px 18px #18374708}
.primary-module-item{min-width:112px;display:flex;align-items:center;justify-content:center;gap:9px;padding:10px 18px;border:1px solid transparent;border-radius:14px;background:transparent;color:var(--muted,#667782);font:800 12px Manrope,system-ui,sans-serif;letter-spacing:.55px;cursor:pointer;transition:background .18s,border-color .18s,color .18s,transform .18s}
.primary-module-item:hover{background:var(--panel,#f3f6f8);color:var(--ink,#183747);transform:translateY(-1px)}
.primary-module-item.active{background:#eaf3ef;border-color:#d8e8df;color:#245c4c}
.primary-module-icon{width:34px;height:34px;display:grid;place-items:center;border-radius:10px;background:#edf2f5;color:#476776}
.primary-module-item.active .primary-module-icon{background:#d6e9df;color:#245c4c}
.about-page{max-width:1100px;margin:0 auto}
.about-hero{position:relative;overflow:hidden;padding:clamp(28px,5vw,58px);border-radius:24px;background:radial-gradient(circle at 90% 10%,#426b7c 0,transparent 35%),linear-gradient(135deg,#142f42,#1b4b58 65%,#244f58);color:#fff}
.about-mark{width:175px;height:76px;display:flex;align-items:center;margin-bottom:25px;padding:10px 14px;border-radius:13px;background:#ffffff12}
.about-mark img{display:block;width:100%;max-height:100%;object-fit:contain}
.about-hero .eyebrow{color:#d8c28e;font-weight:850;letter-spacing:1.7px;font-size:10px}
.about-hero h1{max-width:650px;margin:13px 0;font:800 clamp(30px,5vw,48px)/1.08 Manrope,system-ui,sans-serif;letter-spacing:-1.4px}
.about-hero p{max-width:650px;color:#d6e3e7;font-size:15px;line-height:1.8}
.about-website-link{display:inline-flex;align-items:center;gap:8px;margin-top:12px;padding:11px 15px;border-radius:10px;background:#e4bd72;color:#1d3948;text-decoration:none;font-weight:850;font-size:12px}
.about-feature-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:20px 0}
.about-feature-grid article{padding:21px;border:1px solid var(--line,#e3e9ed);border-radius:16px;background:var(--surface,#fff);color:var(--ink,#233b49)}
.about-feature-grid article>svg{color:#548776}
.about-feature-grid h3{margin:13px 0 7px;font:800 15px Manrope,system-ui,sans-serif}
.about-feature-grid p{margin:0;color:var(--muted,#71818a);font-size:12px;line-height:1.7}
.about-principles{padding:25px 28px;border-radius:17px;background:var(--panel,#f2f6f4)}
.about-principles h2{margin:8px 0;font:800 22px Manrope,system-ui,sans-serif;color:var(--ink,#183747)}
.about-principles p{max-width:800px;color:var(--muted,#657780);font-size:13px;line-height:1.8}
.sat-center-page{max-width:1050px;margin:0 auto}
.sat-center-heading{padding:12px 0 24px}
.sat-center-kicker{display:flex;align-items:center;gap:8px;margin-top:22px;color:#527d8a;font-size:11px;font-weight:900;letter-spacing:1.5px}
.sat-center-heading h1{margin:9px 0 5px;color:var(--ink,#183747);font:850 clamp(30px,5vw,43px) Manrope,system-ui,sans-serif}
.sat-center-heading p{max-width:650px;color:var(--muted,#71818a);font-size:14px;line-height:1.7}
.sat-center-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
.sat-center-card{min-height:290px;display:flex;flex-direction:column;align-items:flex-start;gap:12px;padding:26px;border:0;border-radius:21px;color:#fff;text-align:left;cursor:pointer;box-shadow:0 14px 35px #122b401a;transition:transform .2s,box-shadow .2s}
.sat-center-card:hover{transform:translateY(-3px);box-shadow:0 18px 42px #122b402b}
.sat-card-blue{background:radial-gradient(circle at 90% 10%,#6389d6,transparent 36%),linear-gradient(145deg,#193c69,#10213e)}
.sat-card-violet{background:radial-gradient(circle at 90% 10%,#a28ce6,transparent 36%),linear-gradient(145deg,#51458d,#24234e)}
.sat-card-icon{width:52px;height:52px;display:grid;place-items:center;border-radius:15px;background:#ffffff20}
.sat-card-label{font-size:9px;font-weight:900;letter-spacing:1.5px;color:#e1e9ff}
.sat-center-card strong{font:850 25px Manrope,system-ui,sans-serif}
.sat-center-card>span:not(.sat-card-icon):not(.sat-card-label){max-width:440px;color:#e0e9f5;font-size:13px;line-height:1.7}
.sat-center-card em{display:flex;align-items:center;gap:10px;margin-top:auto;font-size:12px;font-style:normal;font-weight:850}
.sat-center-card em span{font-size:20px}
.sat-center-note{display:flex;align-items:flex-start;gap:12px;margin-top:20px;padding:16px 18px;border:1px solid #e5e9ef;border-radius:14px;background:var(--surface,#fff);color:#658275}
.sat-center-note p{margin:0;color:var(--muted,#71818a);font-size:12px;line-height:1.7}
.sat-center-note strong{color:var(--ink,#294a52)}
@media(max-width:900px){.about-feature-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:780px){.primary-module-nav{position:sticky;top:0;justify-content:space-around;gap:3px;padding:8px 8px;background:var(--surface,#fff);box-shadow:0 5px 16px #1837470b}.primary-module-item{flex:1;min-width:0;flex-direction:column;gap:4px;padding:5px 2px;border-radius:11px;font-size:9px;letter-spacing:.25px}.primary-module-icon{width:32px;height:30px}.about-hero{border-radius:17px}.about-feature-grid{gap:9px}.about-feature-grid article{padding:15px}.sat-center-grid{grid-template-columns:1fr}.sat-center-card{min-height:250px;padding:22px}.sat-center-heading{padding-top:5px}}
@media(max-width:420px){.about-feature-grid{grid-template-columns:1fr}.primary-module-item{font-size:8px}.primary-module-icon{width:29px;height:28px}}


/* Balanced Prep Center program directory */
.program-launchpad{scroll-margin-top:105px;margin:30px 0 34px}
.program-launchpad-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;margin-bottom:17px}
.program-launchpad-heading h2{margin:6px 0 5px;color:#203849;font:850 clamp(21px,2.7vw,28px) Manrope,sans-serif;letter-spacing:-.6px}
.program-launchpad-heading p{margin:0;color:#788990;font-size:12px;line-height:1.65}
.program-count{flex:none;padding:9px 12px;border:1px solid #e4e9e9;border-radius:30px;color:#71848a;font-size:9px;font-weight:850;letter-spacing:1px;background:#fff}
.program-launchpad-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.program-launch-card{position:relative;min-height:226px;display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:21px;border:1px solid #e4e9ec;border-radius:17px;background:#fff;color:#203849;text-align:left;box-shadow:0 7px 24px #16394b08;transition:transform .2s,box-shadow .2s,border-color .2s}
.program-launch-card:hover{transform:translateY(-3px);box-shadow:0 14px 30px #16394b12;border-color:#c9d8d9}
.program-launch-icon{width:43px;height:43px;display:grid;place-items:center;border-radius:13px;background:#eef3f4;color:#3d7180}
.program-launch-tag{font-size:8px;font-weight:900;letter-spacing:1.2px;color:#8b9a9e}
.program-launch-card strong{font:850 17px Manrope,sans-serif;color:#203849}
.program-launch-card>span:not(.program-launch-icon):not(.program-launch-tag){font-size:11px;line-height:1.65;color:#71838a}
.program-launch-card em{display:flex;align-items:center;gap:7px;margin-top:auto;font-size:10px;font-weight:850;font-style:normal;color:#386e69}
.det-program .program-launch-icon{background:#e8f3ee;color:#387c68}.sat-program .program-launch-icon{background:#edf0fb;color:#536db0}.game-program .program-launch-icon{background:#f5edfb;color:#8961a8}.library-program .program-launch-icon{background:#fbf3e5;color:#aa813d}.coach-program .program-launch-icon{background:#eaf3f7;color:#477e9b}.group-program .program-launch-icon{background:#f9ecee;color:#a25e70}
@media(max-width:900px){.program-launchpad-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.program-launchpad{margin:22px 0 27px}.program-launchpad-heading{align-items:flex-start;flex-direction:column;gap:9px}.program-count{font-size:8px}.program-launchpad-grid{grid-template-columns:1fr;gap:10px}.program-launch-card{min-height:190px;padding:18px}}


.getting-started-panel{margin:28px 0 18px;padding:25px;border:1px solid #e4e9ec;border-radius:19px;background:linear-gradient(135deg,#fff,#f7faf9)}
.getting-started-panel h2{margin:7px 0 18px;color:#203849;font:850 22px Manrope,sans-serif}
.getting-started-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}
.getting-started-steps>div{padding:16px;border-radius:13px;background:#f1f6f4}
.getting-started-steps>div>span{display:inline-grid;place-items:center;width:27px;height:27px;margin-bottom:10px;border-radius:8px;background:#dcebe4;color:#3b7767;font-size:10px;font-weight:900}
.getting-started-steps strong{display:block;color:#294555;font:800 13px Manrope,sans-serif}
.getting-started-steps p{margin:6px 0 0;color:#74858b;font-size:11px;line-height:1.65}
.getting-started-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
@media(max-width:650px){.getting-started-panel{padding:18px}.getting-started-steps{grid-template-columns:1fr;gap:9px}.getting-started-steps>div{display:grid;grid-template-columns:30px 1fr;column-gap:10px;padding:12px}.getting-started-steps>div>span{grid-row:span 2;margin:0}.getting-started-steps p{margin-top:3px}}


/* Editable previous-score fields and live overall calculations */
.previous-overall-score{display:flex;flex-direction:column;gap:5px;margin:14px 0;padding:15px 17px;border:1px solid #dce9e4;border-radius:13px;background:#f0f7f3}
.previous-overall-score>span{font-size:10px;font-weight:850;letter-spacing:.7px;color:#58796c;text-transform:uppercase}
.previous-overall-score>strong{font:850 27px Manrope,system-ui,sans-serif;color:#245b4a}
.previous-overall-score>small{font-size:11px;line-height:1.5;color:#71857b}
.sat-previous-score-panel{display:grid;grid-template-columns:1.1fr 1.3fr .8fr;gap:17px;align-items:center;margin:10px 0 22px;padding:22px;border:1px solid #e1e8ed;border-radius:18px;background:linear-gradient(135deg,#fff,#f5f8fc);box-shadow:0 8px 24px #193c6809}
.sat-previous-score-copy .sat-center-kicker{margin:0;font-size:9px}
.sat-previous-score-copy h2{margin:7px 0;color:#203849;font:850 18px Manrope,system-ui,sans-serif}
.sat-previous-score-copy p{margin:0;color:#74838e;font-size:11px;line-height:1.6}
.sat-previous-fields{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.sat-previous-fields label{display:flex;flex-direction:column;gap:7px}
.sat-previous-fields label span{font-size:11px;font-weight:800;color:#465e70}
.sat-previous-fields input{width:100%;min-width:0;padding:12px;border:1px solid #d9e2e9;border-radius:10px;background:#fff;color:#203849;font:750 16px Manrope,system-ui,sans-serif;outline:none}
.sat-previous-fields input:focus{border-color:#718fcb;box-shadow:0 0 0 3px #718fcb20}
.sat-previous-total{display:flex;flex-direction:column;gap:4px;padding:12px 14px;border-radius:13px;background:#edf1fb}
.sat-previous-total>span{font-size:9px;font-weight:850;letter-spacing:.5px;color:#6679a2;text-transform:uppercase}
.sat-previous-total>strong{font:850 27px Manrope,system-ui,sans-serif;color:#384f8b}
.sat-previous-total>strong small{font-size:12px;color:#7786a8}
.sat-previous-total p{margin:0;font-size:10px;line-height:1.45;color:#74819c}
.sat-previous-save{grid-column:1/-1;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.sat-previous-save>span{font-size:11px;color:#617d6d}
@media(max-width:850px){.sat-previous-score-panel{grid-template-columns:1fr 1fr}.sat-previous-score-copy{grid-column:1/-1}.sat-previous-total{min-height:95px;justify-content:center}}
@media(max-width:520px){.sat-previous-score-panel{grid-template-columns:1fr;padding:16px}.sat-previous-score-copy{grid-column:auto}.sat-previous-fields{grid-template-columns:1fr 1fr}.sat-previous-total{min-height:0}.sat-previous-save{grid-column:auto}}


/* In-app AI Study Coach workspace */
.ai-workspace-banner{display:flex;align-items:center;gap:14px;margin:0 0 18px;padding:16px 18px;border:1px solid #dce9e4;border-radius:16px;background:linear-gradient(110deg,#f0f8f4,#f5f7ff)}
.ai-workspace-banner>span:first-child{display:grid;place-items:center;flex:0 0 44px;width:44px;height:44px;border-radius:13px;background:#dcefe5;color:#28694f}
.ai-workspace-banner>div{flex:1;min-width:0}
.ai-workspace-banner strong{font-size:14px;color:#214b3c}
.ai-workspace-banner p{margin:4px 0 0;color:#63776f;font-size:12px;line-height:1.5}
.ai-workspace-badge{display:flex;align-items:center;gap:5px;color:#3d795d;font-size:10px;font-weight:800;white-space:nowrap}
.ai-workspace-settings{margin-bottom:18px}
.ai-workspace-grid{display:grid;grid-template-columns:minmax(245px,.78fr) minmax(0,1.65fr);gap:18px;align-items:stretch}
.ai-guided-panel{padding:18px;min-width:0}
.ai-guided-panel h3{display:flex;align-items:center;gap:8px;margin:8px 0 15px;font-size:17px}
.ai-guided-panel .ai-task-grid{display:flex;flex-direction:column;gap:7px;max-height:430px;overflow:auto;padding-right:3px}
.ai-guided-panel .ai-task-button{min-height:42px;justify-content:flex-start;text-align:left}
.ai-guided-panel .ai-prompt-label{display:block;margin:15px 0 7px;font-size:11px;font-weight:800;color:#536675}
.ai-guided-panel .ai-prompt-textarea{width:100%;resize:vertical;border:1px solid #dce4e9;border-radius:10px;padding:10px;font:inherit;font-size:12px;color:#273b4b}
.ai-guided-panel>.btn{margin-top:10px}
.ai-guided-panel .ai-edge-tip{margin-top:15px;padding:12px;border-radius:12px;background:#f3f6fb}
.ai-guided-panel .ai-edge-tip strong,.ai-guided-panel .ai-edge-tip span{display:block}
.ai-guided-panel .ai-edge-tip strong{font-size:11px;color:#3b5370}
.ai-guided-panel .ai-edge-tip span{margin-top:4px;font-size:10px;line-height:1.5;color:#718092}
.ai-chat-panel{display:flex;flex-direction:column;min-width:0;min-height:650px;overflow:hidden;padding:0}
.ai-chat-header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:17px 19px;border-bottom:1px solid #e8edf0}
.ai-chat-header h3{display:flex;align-items:center;gap:8px;margin:6px 0 3px;font-size:17px}
.ai-chat-header small{font-size:10px;color:#778590}
.ai-online-dot{width:9px;height:9px;border-radius:50%;background:#36a66d;box-shadow:0 0 0 4px #36a66d1b}
.ai-clear-button{display:flex;align-items:center;gap:6px;border:1px solid #e3e8eb;border-radius:9px;background:#fff;padding:8px 10px;color:#78838c;font-size:11px}
.ai-clear-button:disabled{opacity:.5}
.ai-chat-messages{flex:1;min-height:410px;max-height:650px;overflow:auto;padding:18px;background:linear-gradient(180deg,#fbfcfd,#f7f9fb)}
.ai-chat-row{display:flex;align-items:flex-start;gap:9px;margin:0 0 15px}
.ai-chat-row.from-user{flex-direction:row-reverse}
.ai-chat-avatar{display:grid;place-items:center;flex:0 0 30px;width:30px;height:30px;border-radius:50%;background:#e5eee9;color:#39775b;font-size:10px;font-weight:800}
.from-user .ai-chat-avatar{background:#e8edf8;color:#52699b}
.ai-chat-bubble{max-width:min(88%,650px);padding:12px 14px;border:1px solid #e4e9ec;border-radius:4px 15px 15px 15px;background:#fff;box-shadow:0 2px 7px #18334b08}
.from-user .ai-chat-bubble{border-color:#dce5f5;border-radius:15px 4px 15px 15px;background:#eef3fc}
.ai-chat-message-text{white-space:pre-wrap;overflow-wrap:anywhere;color:#2e414e;font-size:13px;line-height:1.65}
.ai-chat-bubble time{display:block;margin-top:6px;color:#9aa4ab;font-size:9px;text-align:right}
.ai-speak-button{display:inline-flex;align-items:center;gap:5px;margin-top:8px;padding:5px 8px;border:1px solid #e1e9e4;border-radius:8px;background:#f7fbf8;color:#47715d;font-size:10px;font-weight:700}
.ai-thinking{display:flex;align-items:center;gap:8px;color:#71818b;font-size:12px}
.ai-chat-notice{margin:0 14px 10px;padding:10px 12px;border:1px solid #f0d8bd;border-radius:9px;background:#fff8ef;color:#875a2d;font-size:11px;line-height:1.5}
.ai-chat-compose{display:flex;align-items:flex-end;gap:10px;padding:13px 14px 8px;border-top:1px solid #e8edf0;background:#fff}
.ai-chat-compose textarea{flex:1;min-width:0;resize:vertical;min-height:48px;max-height:150px;padding:12px;border:1px solid #dce4e9;border-radius:12px;outline:none;font:inherit;font-size:13px;line-height:1.5;color:#263c4b}
.ai-chat-compose textarea:focus{border-color:#8aa99a;box-shadow:0 0 0 3px #8aa99a1d}
.ai-chat-compose textarea:disabled{background:#f7f8f9}
.ai-send-button{display:grid;place-items:center;flex:0 0 46px;width:46px;height:46px;border:0;border-radius:13px;background:#24664d;color:white}
.ai-send-button:disabled{background:#aab9b1;cursor:not-allowed}
.ai-chat-foot{display:flex;justify-content:space-between;gap:10px;padding:4px 16px 13px;color:#8b969d;font-size:9px}
.ai-chat-foot span:first-child{display:flex;align-items:center;gap:5px}
.ai-workspace .ai-coach-disclaimer{margin:12px 0 0;color:#849098;font-size:10px;line-height:1.5}
@media(max-width:900px){.ai-workspace-grid{grid-template-columns:1fr}.ai-guided-panel .ai-task-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));max-height:260px}.ai-chat-panel{min-height:580px}}
@media(max-width:560px){.ai-workspace-banner{align-items:flex-start;flex-wrap:wrap;padding:13px}.ai-workspace-badge{margin-left:58px}.ai-guided-panel{padding:14px}.ai-guided-panel .ai-task-grid{grid-template-columns:1fr;max-height:235px}.ai-chat-header{padding:13px}.ai-chat-messages{padding:12px;min-height:370px;max-height:58vh}.ai-chat-bubble{max-width:90%;padding:10px 11px}.ai-chat-message-text{font-size:12px}.ai-chat-foot{flex-direction:column;gap:4px}.ai-clear-button span{display:none}.ai-chat-compose{padding:10px}.ai-chat-compose textarea{font-size:12px}.ai-send-button{flex-basis:42px;width:42px;height:42px}}

/* Floating app-wide focus music player */
.isomo-focus-float{position:fixed;z-index:10050;display:flex;flex-direction:column;align-items:flex-end;gap:10px;touch-action:none}.isomo-focus-fab{width:54px;height:54px;border:0;border-radius:50%;background:linear-gradient(135deg,#5269b5,#2c376f);color:white;font-size:26px;box-shadow:0 8px 24px #18275c55;cursor:grab;display:grid;place-items:center;position:relative}.isomo-focus-fab:active{cursor:grabbing}.isomo-focus-dot{position:absolute;right:4px;top:4px;width:10px;height:10px;background:#67e3a2;border:2px solid white;border-radius:50%}.isomo-focus-panel{width:min(340px,calc(100vw - 24px));max-height:min(76vh,680px);overflow:auto;border:1px solid #dce4f3;border-radius:18px;background:#fff;color:#203849;box-shadow:0 18px 50px #142b4b35;padding:14px;touch-action:pan-y}.isomo-focus-panel-head{display:flex;align-items:center;justify-content:space-between;gap:10px;background:linear-gradient(120deg,#25376c,#586cb5);color:#fff;margin:-14px -14px 12px;padding:13px 14px;border-radius:17px 17px 0 0;cursor:grab;touch-action:none}.isomo-focus-panel-head span{font-weight:850}.isomo-focus-panel-head button{background:#ffffff22;border:0;color:white;border-radius:8px;width:28px;height:28px;font-size:20px;cursor:pointer}.isomo-focus-panel>p{font-size:12px;color:#748392;line-height:1.5}.isomo-focus-choices{display:grid;grid-template-columns:1fr 1fr;gap:7px}.isomo-focus-choices button{border:1px solid #e0e7f0;background:#f8fafc;border-radius:10px;padding:9px;text-align:left;cursor:pointer;color:#2a4157}.isomo-focus-choices button.selected{border-color:#7085d0;background:#edf1ff}.isomo-focus-choices strong,.isomo-focus-choices small{display:block}.isomo-focus-choices strong{font-size:11px;line-height:1.35}.isomo-focus-choices small{font-size:10px;color:#8290a0;margin-top:4px}.isomo-focus-now{margin-top:10px;padding:10px;background:#f4f7fc;border-radius:12px}.isomo-focus-now>strong{display:block;font-size:11px;margin-bottom:8px}.isomo-focus-now iframe{display:block;width:100%;height:190px;border:0;border-radius:9px}.isomo-focus-now button{margin-top:8px;border:0;border-radius:8px;padding:7px 10px;background:#e7eaf3;color:#34476b;font-size:11px;font-weight:800;cursor:pointer}.isomo-focus-foot{display:block;margin-top:10px;color:#95a0ad;font-size:10px}.focus-program{border-color:#d9ddfa!important;background:linear-gradient(145deg,#f8f8ff,#eef1ff)!important}.focus-program .program-launch-icon{font-size:23px;color:#5266b1}

.isomo-focus-panel{position:absolute;right:0;bottom:66px}

```


---

## FILE: `src/lib.ts`

```typescript
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const functionUrl = import.meta.env.VITE_SUPABASE_FUNCTION_URL;

if (!supabaseUrl || !supabaseKey || !functionUrl) {
  throw new Error('ISOMO is missing its Supabase configuration. Please contact the administrator.');
}

export const supabase = createClient(supabaseUrl, supabaseKey);

async function request(method: 'GET' | 'POST', path: string, body?: unknown) {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session?.access_token) throw new Error('Please sign in to continue.');

  const response = await fetch(functionUrl + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + session.access_token,
      apikey: supabaseKey,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return { data };
}

export const api = {
  get: (path: string) => request('GET', path),
  post: (path: string, body?: unknown) => request('POST', path, body),
};

export const auth = {
  async getUser() {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    const u = data.user;
    return u ? {
      userId: u.id,
      email: u.email,
      name: u.user_metadata?.full_name || u.user_metadata?.name || u.email,
      picture: u.user_metadata?.avatar_url,
      scope: 'email profile',
    } : null;
  },
  async signInWithGoogle(requestedRole = 'student') {
    window.localStorage.setItem('isomo_requested_role', requestedRole);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin, data: { requested_role: requestedRole }, queryParams: { access_type: 'offline', prompt: 'select_account' } },
    });
    if (error) throw error;
  },
  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },
};

```


---

## FILE: `src/main.tsx`

```tsx
import { StrictMode, Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import PWAInstall from './PWAInstall';
import './index.css';

class AppCrashBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('ISOMO rendering error:', error, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return <CrashScreen message={this.state.error} />;
    }
    return this.props.children;
  }
}

function CrashScreen({ message }: { message: string }) {
  return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#f5f8fc', color: '#14233b', fontFamily: 'system-ui, sans-serif' }}>
    <section style={{ maxWidth: 520, background: 'white', padding: 28, borderRadius: 18, boxShadow: '0 12px 45px #14233b18' }}>
      <h1 style={{ marginTop: 0 }}>ISOMO Prep Center encountered a problem</h1>
      <p>The app detected an error instead of showing a blank page. Please reload once. If it persists, send this diagnostic message to support.</p>
      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', padding: 12, background: '#f1f4f8', borderRadius: 8 }}>{message}</pre>
      <button onClick={() => location.reload()} style={{ padding: '12px 18px', border: 0, borderRadius: 9, background: '#155eef', color: 'white', fontWeight: 700 }}>Reload app</button>
    </section>
  </main>;
}

window.addEventListener('error', (event) => {
  console.error('ISOMO window error:', event.error || event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  console.error('ISOMO unhandled promise rejection:', event.reason);
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => registration.update())
      .catch((error) => console.error('ISOMO offline support could not be enabled:', error));
  });
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  document.body.innerHTML = '<main style="font:16px system-ui;padding:24px">ISOMO could not start: the page root is missing. Please reload.</main>';
} else {
  try {
    createRoot(rootElement).render(
      <StrictMode>
        <AppCrashBoundary>
          <>
            <App />
            <PWAInstall />
          </>
        </AppCrashBoundary>
      </StrictMode>
    );
    window.__ISOMO_APP_STARTED__?.();
  } catch (error) {
    console.error('ISOMO startup failure:', error);
    rootElement.innerHTML = '<main style="font:16px system-ui;padding:24px">ISOMO could not start. Reload the app and try again.</main>';
  }
}

```


---

## FILE: `tailwind.config.js`

```javascript
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: { extend: {} },
  plugins: [],
};

```


---

## FILE: `tests/tests.json`

```json
[
  {
    "name": "Choose a guest, student or teacher entry route",
    "sanity": true,
    "viewport": "desktop",
    "covers": [
      "role-based entry selection",
      "guest public-library access",
      "student authentication gate",
      "teacher-only portal navigation"
    ],
    "description": "Verifies the welcome screen offers three access routes and guests cannot enter private tests or teacher management.",
    "steps": [
      "Open the app while signed out",
      "Choose Use without logging in",
      "Open Learning library",
      "Attempt to open Skill practice",
      "Return to the welcome screen and inspect student and teacher sign-in choices"
    ],
    "expected": "Guest access exposes public learning resources only; private skill practice and tests require sign-in; teacher management is not exposed to students or guests."
  },
  {
    "name": "Save a student's cohort after account sign-in",
    "viewport": "mobile",
    "covers": [
      "Google and email account sign-in options",
      "required cohort onboarding",
      "cohort profile persistence",
      "student-private learning access"
    ],
    "description": "Verifies a newly authenticated student must select one of the supported cohorts before entering the learning workspace.",
    "steps": [
      "Sign in or create an account as a student",
      "Choose Cohort IV in the required cohort step",
      "Continue to the student learning space",
      "Refresh the app"
    ],
    "expected": "The selected cohort is saved to the signed-in student profile and the student enters the learner workspace without being asked again."
  },
  {
    "name": "Keep the teacher workspace separate and assign learning material",
    "viewport": "desktop",
    "covers": [
      "teacher administrator allowlist",
      "teacher dashboard isolation",
      "teacher assignment creation",
      "cohort-targeted student assignments",
      "teacher cannot take student tests or use student materials"
    ],
    "description": "Verifies only the authorised teacher sees management tools and can publish a cohort-specific HTTPS resource assignment.",
    "steps": [
      "Sign in with the authorised teacher account",
      "Confirm only the management portal is available",
      "Create a material assignment with title, HTTPS link, description and Cohort II",
      "Open student test and lesson routes directly"
    ],
    "expected": "The teacher can create a Cohort II assignment and manage learner progress; student tests, student lesson navigation and the student resource library are unavailable to the teacher."
  },
  {
    "name": "Open a lesson video and complete scored practice",
    "viewport": "desktop",
    "covers": [
      "Khan Academy-inspired video lesson sequence",
      "video embedded within learning flow",
      "YouTube-first DET resource collection across all four skills",
      "official DET handbook, sample questions, test structure and scoring links",
      "Arno practice platform and Arno video walkthroughs",
      "Quill grammar, proofreading, sentence construction and reading evidence resources",
      "YouTube official and independent DET tutorials",
      "College Board SAT Reading and Writing, Bluebook and Student Question Bank resources",
      "scored skill practice",
      "immediate feedback and mastery guidance"
    ],
    "description": "Verifies the learner-facing library presents an embedded instructional video followed by active practice and feedback.",
    "steps": [
      "Sign in as a student and complete cohort onboarding",
      "Open Learning library",
      "Play the embedded lesson video",
      "Open Skill practice and complete a task",
      "Open Mock test and grant browser camera permission",
      "Begin the mock and confirm the live camera preview appears",
      "Switch away from the test tab or exit full-screen mode",
      "Acknowledge the warning and continue answering"
    ],
    "expected": "The official DET walkthrough is embedded in the learning flow; the library offers a broad collection of task-specific YouTube tutorials, full courses, mock tests and general English development videos; a completed skill task produces a numerical score with feedback and a next-step recommendation. The mock test displays a live camera preview, warns when the test loses focus or full-screen mode, and continues without cancelling the practice session."
  },
  {
    "name": "Maintain private student records and cohort-scoped assignments",
    "viewport": "desktop",
    "covers": [
      "server-side profile scoping",
      "student-only assignment retrieval",
      "teacher-only assignment writes",
      "existing baseline-midline-endline assessment journey",
      "private progress and report authorization"
    ],
    "description": "Verifies profile and assignment records are scoped to the authenticated learner and existing assessment milestones remain available only to students.",
    "steps": [
      "Sign in as Student A and select Cohort I",
      "Open the assigned materials area",
      "Sign in as Student B in a separate session and select Cohort VII",
      "Open the assigned materials area",
      "Attempt to call the teacher assignment endpoint as a student"
    ],
    "expected": "Students receive only assignments for their own cohort; Student A cannot read Student B's profile or progress; students cannot create assignments; the baseline, midline and endline assessment journey remains intact."
  },
  {
    "name": "Teacher opens and exits read-only student preview",
    "viewport": "mobile",
    "covers": [
      "teacher-only view as student control",
      "learner-facing navigation preview",
      "read-only preview banner and return control",
      "preview cannot submit tests or save student scores",
      "teacher role and management permissions remain intact"
    ],
    "description": "Verifies the authorised teacher can inspect the student-facing layout without changing account role or creating learner activity.",
    "steps": [
      "Sign in with the authorised teacher account",
      "Open the teacher management portal",
      "Select View as a student",
      "Inspect the student home page and learning library",
      "Attempt to open a test or submit practice",
      "Select Return to teacher portal"
    ],
    "expected": "The learner-facing experience opens in read-only preview mode; test and practice submissions are blocked; returning restores the teacher management portal and permissions."
  }
]
```


---

## FILE: `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"]
}

```


---

## FILE: `vite.config.ts`

```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: process.env.APPDEPLOY_VITE_OUT_DIR || 'dist',
    sourcemap:
      process.env.APPDEPLOY_VITE_SOURCEMAP === 'hidden' ? 'hidden' : false,
    rollupOptions: {
      maxParallelFileOps: 128,
    },
  },
});

```


---

## FILE: `public/icon.svg`

```svg
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1024" height="1024" viewBox="0 0 1024 1024">
  <image x="62" y="210" width="900" height="258" preserveAspectRatio="none" xlink:href="data:image/webp;base64,UklGRsovAABXRUJQVlA4TL4vAAAvzAVqEJ/lNpIkSan7T0LCfxcw7o6f7hJxwXHbRpLEwb6mk9qAN4ONa87qww4iSVKkmnvyLwVt3TMsdDfDtpEUuf9mj/Fh0yRAgBcE+MELfhBgggtesMAHXvCBABtkMMADNthggw1+0ECADDK4YIIMMshIUiAQroUJPhNMIkPUZKQ6WTVuViKBCTVIqlPI4kchq6E6WfwZQ9Qgqy4aRHTxd/kXl3R8pV5SL30/Uh/7uOqF3x057Xcih12/B3Mrc1tMe5n3Mu9laWVqZWkLWteYiQwxlmmJZAji9TSI5/PXZZnSaVnS2Kea35DjeOmUx/XTZb8xIRpzRWOkPK6P19NkSqZ83uZx/TT2fhoTBO9qTHyexhRQQP7zfv/p/TS331E+3WQgQAzbgq0MW/mcK5dk/KTejHVOLOmaUm+pt19/cwxdXd4P4yhu28aR9l877eo7IiaAv7W6gzmb7qbCRirAVib1NboRweACtmO75fqyba3Jtm3b7vTkZ/FZy6kksXSiiAgI1bCERz72bZtz8zib171DRP+h0daOxTq0zJXMWnNL5SuEHxjm/5Oc6sq4pqJRE+fmjmbiJOMeFcVn4aJEkVOFICBLwg4B4oJLXFBBXIkIRpG3AFHxeuSoLMK8wjD97+5/L+eZOam63RH9lwXbVp1I+0JByOUy7x4jXAjafpz3cvH0n6f/PP3n6T9P//mNKMcevJveidlv6bht09Lqpi8IF/Ite/vwTudrGvVmTfHTN8Wt+kML0wNEaHdp8if2fMOafKvWvYdr1mV6oOi35wiS/QNjDzLV79PLo6y4OS+PF+XGvMW75R6+sr3YJiLrTZkwCYl+U06jNImJ7Zas5+QY5ZasJ8h8Q7ZxEhXpjqyKKjdk9U6ubNO4kytdmnEvTn9aJnG2u/Hfd/I/F3lGvROnOp0UkO7Fa+7kK3YN+BsxUQPuRsyqgXEjxv/2gPL0n99mUv9M9WbbvZyogeVensHXeid+jLQG4q340aN3crvGCHdyk2NkDWtuxcJpeFrdnfzPdisvFl04b8bCq8gQ5k6cXkmBeh9fXW/l1W+J5w1ZJOG8vW7jWu64k1cmd6Q7eTXPx35nboAFme+6M0uJ5UYu0528OaFcvpM39Fk/buRN8DfinbxxLP1xI2+21l7u4w1KPEK5jzf19prabbwR5vfjvJeLp/88/efpP0//efrP03+e/vMt/3n6z9N/nv7zLf95+s/Tf/5cHtUgJsPcBNYzbt5mHapYaz3jB9VhacKgVMxnHATJFbzykHPVoFTIOriSyXvlcCiZipd3REmuOGR8yviFjCNYcl5lWLiPTCnnyCHZYnmYueTw2Hbtee9Nbt/kujeQi649PT7iuHRfHOqt7hcMmxyfdntXt3xyM/hqctxhrF6qDunqF5muzx+dXVDqclftnhw6DFIYwm0pYNE/7vZuRcjVBcupbCkcrrVN78beOb28uRUoV90jhqv2Q7OmwxI11zm7uhUv1xcn1AJ3mCdTS449+N6/0oy6vofYc6lmfPIyDCWyyM3F0VeNTC0pbr73r+zIW0yl0ft5Rn9zwJVL0DCSvafY1685SmP2vW9vnKUfQpMw9n3zj2ru6O7jXhp9e2i508tbueT6rPMVIdNKXB+xL7+40ei7cX3QzzPcmx/I6N0nxfdnjkf9e/Jx4e8CcvQS7wdg9jE32pSzFP3uza2EcnlMyXjhR3l/IefHvp+ZkEAvJsu+zo8+3ta9mLr3vGzrpF64zUrgjGvxof5xG41KGA2U2wCzkqd0mgH1ZVM/PYSfgi19ZHf+NMxCe3HGO+jketOKiU3f2XL82iuEFzjj/mjWfbF1XivXL3Eptnu3MstNF87kgo/oHs7KvqXT1GDs3WZp93HLtq3ry6RH+Hh9V+WXazZNYtkK5y85vb4diOSZDtzGR7HSex1ZjQzRBsxKLp+CUZv3+Nk6NReaF1ZHwTFEu8dCV/OMOXUUMv5H71mfTcv+7HrV/etETddPfW8WOUlaxRKJnXI98fcpV97vJhZrlMDS41hOvUy+qtdXj608vgXbHytgm7s9r5M2EaqtOuJeYse1pO2z/t2EpO5R71YluTnVRWHRTdK3Q/ekMxxB52Hni4E6qm6h6mXkCBOCWFLjp3t4cauaXIEdJAuhRtkf/onehxbfOJPEP6j38sIRPl1Cip+0Ca4dRDwEPXmd3dwqKBdQpay63Wmq3iOlLHqvHxOLT+a90I70SBdJT1jM1SMtE5TwmU6c9ixjLbUqnYFDlyJVRSvV676/LIo/XYavax+bhzJ+5Sjf/aT03pyLMQeQ7q260utAjYWaxD/IDZq0i1WH47xD+EO7yNnux/v46oqAxB14ewz/ELpQKeHGS/3CrKIT2jmNlBnBcd4VHHcw17y9SEHKQcI46zbmWHzSTySWHGTzVnXpHSrerNf3QnvbhuIXIKxZoVzKtZnzCcBPzFT03NkCf8gM7AB6zxwSNtUuPFHbhFfXnTEOHF9eJ3o1EsGOO5fZfqLw4UpxPOhLTIte4APx+OZWC3IOeRXQPxHLrWk8j7vQaH7iIbZ2mej27yQ+2Jou5ArQyqlnPuiioTlDS+V53M0MY0fWLyS/hf86xnDRNfOW1wXULm/1ITdH6oaoKulpd3h774FqJ+P3uiwZwoIcqHeB2CcewlfYBew9oxU5BUJFe5DZp5Pgu4ikZYpv4J3ydAwXh7ZyuYNLoAtoQzNyAbRY0TVhGgRlxHYTvyu5pXRBPvGShZIxrMhiyMspynxEPWPOu5Bc9Iy5kTlcHgJBb+RvvCF8HUL5ods8+lXTYc9WEOkYDEXbra2N4VEujv2rXvfs2PItcPG8dy2neShozcNX5HN9EoheQ7nyMBi4RlR8gS8KaaIkdtTlgmc1c0cOlhyfnvfkCx0gaI3vvB18Jh8f8tvw8oxC9fClphkvCZ2XdxyN5er8pOPgy9HZxbVkLQJBZzBynxPTa6hkhS5czNfrQSC2izQGy/X5yaGDKEzrppMw5EKNQckpSkzvhxMxO7lZyRIWi5HhUR5z7J11HPFyfH6t7XAI9GgpTu5zf4jfJkfJJB4GnygaHCGxGBke5TPGy1Neu7XPIOG+0nN+LVvQp+/dQvFCJE2DoCSQ1IWd20QR6MXa46rMFK/OmEtGPhuvT03beQaZm7aT9bHPahwFUgVXlxyOoSdhYnOU0eiYA2xFZAjOF9kvKxl6vDnvMD4CGNibR5C56ckJxkcIJ5cyBPLXw9MVnJYxVqbHnetcjFE1xQ+YxX4ZZqmxd+owyOjE1Ow8rsxMjo+wPA/bvZann/vXdUh1DCPXJkahU4xiz3D82sNmvnDNdgFkjjYDxsURwwWdiXdz82JkdmqM4WLPaU+a8IOhlvhqelNmFhROMcf42kEjV0B2oHR5JftlkfQdAKxLjsLY5Oy8WJmZoJs9Fp25JH/83+3r6C3+9kknOeaSjLkxvYZawQkTb7GbD1FPuQJg+1F8xaDUkimqXVFmJ6kFR4LX/2JVWmeXF4VN/OhA9RoqQtvvJ+YiGM/G9ObtUG9D54YhNzpJKZGseudSuCdesjGNkSc2In/JxeR1DVWAl0/sp2y95WSuXnFN+UOjD69uzym52sTsvGzybkwiM+CzCbmKrqiO4Y4bzD3IxtD2bFhO4Rx20xzb/UO3oYvLDkV/al5Kma3XKJlrge3BK9Qt6QVqHocb1QhkHnV5+UoDpNmsdH3iVKdSojnTHZ+el1emKKbPbsQZp9yFbqgjNoaeJge5QEQ6C1V/YKPJVyCUPGTbDIvx2Xm5ZRoex3R4IXKtAGBhoB8KqavFz+6HZ3JuYQVdjJCsMEiPz7DhKLDnVMocX4kKtNsW9fTBwc2B3qlG/fOYixnSStQeRIvf4l4+FHvsftEZSVldVjDMOdUyXXE6SmhtUl4oG6/wTKr3wzviYoi0l6LFWV9jqd+rpuWszYx2vTGunHxdasDmjgQV9pyByN9sFICcL3ikej/sGt5iijQXr2Hd9pj6hNakqmIHq269USmfbp2btnVrP3uTGuHqcSBjdTs5/cs14YVnjqGZ0AjMErxUqpEOAtxii2zGkuR9dB5bK45jmykdVv/yWU6Mk9LZM/XPRjHnzbgW5LiRJr4eENynnQ+f+BHm1xqC63Pbgg693mNPX/iF6CZZenQgtPy/qZdPRHqtGv6i/EttZRbePr4L43+shuOTMcxff/Ilc1Lp1sdGDLocXkpQZExRC8j4nLjXSiF/p+LnTpciredjrifKLzSGp5/e1PmYvnkirH0PXq+0lARZd4LUyTzG5B8+zo5Rnlpz7yZGHVFyJkGRMa4eiI+/tzweUYvhRZuySVWhsJwP+YUoPyDDq3TEt1wfWkdllbmkWcoMWqWnHpiU3uWff/8RE7KUTos5BzZ2I6DodxlCqAGa0+lLWPuiSTl0V7ataqoXYEchKKwalUBV145d4Yks2EnCLbZ5DTRu1/71j9p056bGa0a4HF6J89v4/hFoMVSf+NDj/Hj0JYgSt+UjN0DvDzSK56rsLOoU25K6wPBuJnJXVyqK8Ht4Dqf3f/0LZXZOjXFtsV/eut5A/OBNzJsU8swb3HqBH0jvB69PUFCdB6ouNtCqhNTHb+N6FSnGLj3lqxH94WvcXrVVdjYbSRF+IhRkRXWi4gq21KZkuKrDXH/wtaMchFx7B13yGDae+FSYb5j3jVdJwy6wb3blRfs+vIp8vmaMC6eyKFHwvlBLfAxZH2Bd0dxtJMAXa6u7h5dEV/HyCzPiL+tMjrBuMW4Fcf9y3Rwc0E2ckgkcFPvvBtw+nJyCwvrAVJku6lCY2j4nRe04oMlyC2kEvL6qBz+xf+Bqf2NOvD7LuUJJxBjQ4GvfJcy8/R0yMUt3QNAey0Gz4IVzwX+4ftZvg3G1+F2pwMV0wi04/FIVl4DuV4Vfof+M4YpOqSLwRqSFhS6ZgCGvO6KCp9bzrAdO5xfHfadVv/ZNzy5uIKseT0OMy6W16S0B3X/8j3CP6FS7rujNfi5CLYpJ7htgcCVCpy5SeVI0JKggcL47lBtSU8pEZtXmLObRaAQAbaixVP/xd2/5z/+V/kQvkWFpdlAQ41F9kRI0xvbBoUPP1NpIPAAuKDeEUo816JDruVlH0jf6tlSHoSXFD47+r//X9CnvS3J1PMgICn8Q56EBB18hkMLQwXJBjzQcatfYGeoHuzocrTzgset42OhYrmguNdd/y2abK+3mhFagIGTE0jIllBUCNQw9AJTkR5HkZXGGK8czaiqB3Tgck0dntQXvYoN8fnNSlgkt+t//o7LblZyQcPPbcZ7eABrNVGSCVBS1oD4jbh6yKz7onaIS9nPTdNU0Di4pJppHi51aIoebCuzPPk6x/S96Y94fXgswcrdCCdlQDvQtiqW+H4iJrGpZORYSqWqw0pvGziZWVsAKcaqQ81+Ii5M1+n6EKpQiGrW/RRqOyTPZnnbwTZ8rqHghk015VKtHszTmmwYtywh08uYP3/BiU2yoJmyM0sxn9K1lZSH/mjQcF9LbV1EzBJ7Zf/fGJq3+rFaPZ7lKs1OgZRgzn6z5w5frkqvZ0LSoWIftvC1gS7s8RuSaVCbCPWlAKyxAD1nj5DhmQlHcA9OH6fVFXssuGqM8hjxM1jxlJ05dVOkodRNCFQiniOEvCGWClTvCQFUjLA3Ci4JZhOgR6fxZuFYso8nLzAEOe0+D2EdAXJwwE+czUTYdo87+4VTJRs/RVxf9nsAskbdcJAH6Fq1mKObw59ncTHW2lbAP8okErGKnVEjt5jDKkFoQqjQH2iwqsLj+Chl6eOH34j/OpUGgGPd0gau40fqIBExVx2XjXUGlMtjKzSo6pzLgHA5hsFeWhY5Smq7R1sWiQMDv5v73wCHVQEUTHMAJbpgcZZ2KX0pz8hWE4SurUXhSIwk3feILqFtvQlBr6u3pk49u/Bo4JHXuyV7uWiDxfAhyYPW45pWMi+wOyrWC8UaxsBpEREF/pNkiMdHonFi1nEI7guuhG/hj8pCuUxQNQaf5UGYDq1/IcRklMa6TrhdMsQmpMoPgWNAVV8xCYFszI4putZmLPR3pP9IPzYsTl0B9FuT7fjZ3v4HHD+LFK2HHWc6XmnFoTwCRJ1axKMKbV03VLU0Mc8g6N/RDYz5IYbAwLBRzVZhBI6NNujKK+NjNYi2TRRwC2T7giK7bH8AXZ3FK4X0drmaQdf6UGK8EsUz0cvdUZ+dZ3JQF4dCi4dNMvOLSXVaxiEKMsWh2bsKsMB+N40BU8aWnKCMvsesf4rw0GIoyVbXxCPeSir+LSOQVp1jV4AwRTbUULy9wwZijAqIEW7Kl4wF2PdTDhwZLUV4oHGse4fU8eglB4bDC4wSh08k4wrUfImFGUJ25UfSNTFRbeoEOUtHvx/3vwiyTVVRmx4hPS7QY5o3Cv6+Qb420LKvYQ7eZIuE8XVx0I1LU00Et+iuKUYoX3qwEsBvtOo5oBSkCg0txD9Q2DHwy13E/Q6pOnFlh0VN520VRi/6ZPAHLe+KJBnXpIGxEywZ6EDgZFxVlh+FtQfoR4hJOGoVFtV8JlgJRhJP8FMsJs0A81RCqSoBxmi0stbMmNxjPEJUsEGbz8YaotTlBMVPWw7MMXRT+hDzBVMVTlcpz6Bv2E4YEf2t1KEiWy91Msp7FEhU70prUQNE1Bn9H9nCnVCETNYlAqVgUqPyuZxkUjUNFcy8S+O0W6xkm2EKkYuJ3Ir5C2uqTzJ5g8C9xFmjJo+CksKynW2Y6+vUDeITNCjpw1Zk8yrVYTzEjbntdUL/2H9HBxakMYpWfjPHckCopJNUx5FVEzwlUb9YorWeAVrCe3Q5VTPw+PXwRRKzyhzE+DGBqwVMRKHfHM52WBhz2T+Pw9Pg82Kpag7krfBFp3UDWtSBZPLeNx2yKZuWOSNQjIMd65hZVLEBvmHBGYCazrNJsIds7+vCyAvq2TzkAoR4ok+NP0ZYuuiJVUgBtwQwgrhT9JrqeGyf4aTIF35vKnGwEjI3hHggYdDpTo98BojaqdPn5V2IZuvSEGH6qHJ7oPGOwogUbIlMhbpn4RYLNxuOaCTbPYFqvQWlZF1QIj+oICTD2lNGI/3EbpzhPRFNUemB3fCOxDbxHlSkck7FKKGBVF+CqXDIa+UqIlhySFRmN5BRj5hkUNxye1wQwM26rRXMpo0az5QlHxiqlOFNCHKcbU9TI2Fm05I+JisxJRQg840NHpvnJFlzfssxsDqqAOiKS8YyVObm4ZXQLwPIotJucMLNIPPUgFH7h9Z3qTNaBSyCiYgciL6bgUfYiMr7cE+gWAIe1dJQON38b/+ExYO4JwyLhF5O2Up35Fzzsz+MEJ4cNY5RqCatQBsrsM1CfwVSiHfNRLnj5J3ZeCWWREEzjRjUTwg01gnuWVU1ZvVtCn4alZrLYs9RNOLRjvkoPmBeDdcBSTqn/dhENiMs0Y4Bo+Ft6zpIwxJJuCVns9fVQ/3sSb/FzjqEdM1J6OKYWG+zKVXVYiHrdjgbIgRrB3ZGJ2w4dKaiBoncPtnNlEXnU6Rzt1uVcPQ26OhHGEnHFSh0iclpEig8KAOXQP2Kbie5qyRDGJCYz8b8FlRntvP9w8jj+1P8NHq3ENG9dVh0OonRMX2ZMNpCgDI7JjVdL8NrfGCMjD+5JMWXGhNpxVIZj+I9oo5VY1u5SwYeo/26mmg1hwAxTWAj9X4BDHyyhG/pyekvEsZgyk9fVw5uOMJaJQ1VYEeliEPWX6OJxRoUnrRdrLO6GUNBeexeBpzCP4N4oEfuaoZnkp37JuWvQHJj7+KEqJEQq0zUjQ5LeIvQYBXsMR0MYzs73uo47UmnWoRJo62LVqTBeiMqKgBlKT/UpbAckQYr6ij2GF0tYxYvtcLDNdXcaic/o6OsBjrnh4i8JPwI8hyU1cCdRUKMTQDKD3DDRTG/cDCGp7WgEtPxDsBYM7QC0oTN0DGOMPj0l4aicV4MVE0f1itcBUmn508GGJhtCM7NDkeRRve5CdXbiFCMdSQahi/sZF8RWoKlBxMRTTVbZAUlWDQv+XWwFJNwK0h0yyzV17DrtDcqso2xSnyIcdiHYXTaWlaATpaOyArLJ/W3Un90SiqJedMJxDfasRquWcAijJcrEoSgMYVQJGlE22ABDQBbJrW3a2BLGrKi+x3vltwY7bW1uk5o6OxTGQ9zJlwq4kyi7nRDbGjU97YGJZsOaNA5usds/Q26iv7G5S2pq7PAQBS6jKuBBCVTTVXY8CtFpLgkmAYYlDG31KZ63QixDmAnkKeq2N+0+6d1LZ4c9HBUOJ1+BAkSmcZ2bmewoc+kQ02QNptAt7NVLIXEf0Lhpe9PaPmXcKanf8ox7+UVPDb4TngLsTDmpghjXIlNklTKICNtGV1+2zMjkLG66OoAYd6q3S1ZH3DwDsC0ruqAAHRWusUTw8JLzlYRVlmICs9qkftRVimviWtkfRKJmVVsuy7iN/jknz/GFayhAJcpqJ1JXhSdFDrEgZUDUl/DSuFVFPM06lELobsqmS0SfMGy3b1GVH6oxU8ykyk0/T4atKIDgnEi1Nqg9h3Sn46hpa3PADjBVna6M8p74HWBSDC63MIH0zJeIGY0CtoZkwcTsAOYV/swhVXznto66Qpf1GKQtzZ3gn66OWe7iitLjmVKAXT40Or/Y7YC/6WYHH71cK9NW4Y07HaGkdo98clJ3J7jhVHSlZ/2JsJk2lUhlqQ0BQYiWhbIqN1xf7RnMSerWYuwTtnR3ooewxAsuH195+fvuMeXgim355QCGQ8yAQN4X2dEZ6QK0mmOQFT1iiRlIOWkYwzn29KsEp5ksFNKc0Ul5aQawr4rTvVhLyK5ZihWge7uvM3/CfG5hziH4HDaGspN+IsgltTfNYLUC6Jc4i5Q+1cOyNUlysAkTiADs9+xwu4Thrig7/RIRwGhSsQZpskn9qpAQMUM3g8diHETtLRb05haGf/W5nI4Eyh8ruKbGiWAUuexpTdsw28NI00DVoBG9fQZw07hJRX+KGF4EeJYG4H11wF8bZmRAnsKFB+xtJkp3IsSgjrd4rl2CDRLtKV5w2Xrl4YMaHD8QdqEteXLQxDI5xpoZUKMMVIK8CGjwtgW6XPvwt8jDY9yU7EQJhC5DOHkKKWcPEOPkcKqfd5fBWRHdO8gyA7obe3rMtXmtKzw8J3bE7LLNKg8IkgT+JuyEp+OAtk7xeOgSN5PLTy55s8qwE8WzxEI5XK/AjACz1OkUP16Ruyavv8bkjReyyzoWQJhK6aLWoTIDuYPRKQEPHf6aZjFtwbgI7mYxOoH3wV4wqZM0tUqVMMWhuZAaUYkSLwYjOQYfEBkFOrdrFUvAobmcXIHLL+S8nBjb0y98hWMOOGYgjLTcwf0M3rhWzoUBVBM3k3XsJDG3E42FCsYUfCzbYCWEmPtd9rnqHvgwxC9r2kwhiqmmhutYjJNsQFiNwr7VoS+pEc4+Dq5g93hG0Rq+IDFCsLepZc7YzyylRnj76HDY3LsX1wbDLLB8Lt1SZB6tdEoMVfqkicWaLqPwDpinDgBYSFdJy0NPO/EzwwSMkWcOmhhMAGuhi0OZrk7HXBGuGocLGKM7GzQx9rflM9Lqx4Jzonf7sAGj9YmA2BCy3gWce1FoxdfrokNYrd7zxuVP8IxRA4UOYqSeGcYzdkfbXDvAwnNRRp5+ugPXgMM3dahgAmOoUn8Thrhhi4yGOSesfsrEkH6Fj1jEBJd/Iuk6bT4M/TtSPyJ8CKRILPZRTWWMUeCtjhqKeIGhuUNjjejgrkFYj9H4hOdGAN34Ap5JjDw1jHGnzQEso5XK2uUMPEaY4SibOpNZQkFUbI2guVh0wBTSVNpxU9qlQxwjkf9053rXfI0gX/sWhJqb1jJ1cC/olkvCuRc/T0kd/2PAfo2gNunpNKjJZCqnW04oI5X41+tSTEumq7uicNFYQZMtCTPJv7jFFp2teEUNwqT90MDCS51ZST5ImtGYoAkO8UuVRnCvQzUZTQV6db3bhfzB4HgR8JMaeM0XdTmLeEFraNDAyawzgvsYtIJoxoolvU6KcUh43UUjSN50oQjJRFm4QsnaGSwNqkqrPuPgIH5r0FrlwiHXdoHVvb2aOiMV3RoQZqImpFVLk9xwjptNBnZ1d59zluUFN++wanPsXmskPanbgkWbVEpITMit2hZilld5KxoAZsVQe0u8YLD8SBxjrIougVOMo7CE5jiJgjAjWWdFXg5YWNfd2NMqA8dMo075Nkckn5YweJKYFvL/IqxyTc5Pe4yXfQKWGeuK+lwWXc9hW9oi1/ZweQmcMdlWlK7OsvotdMcVme4n2AkaFMGe5k74cRjSRQxWiMc6qQnFtujto+LBeNSaUdEq8zkSmAa6t3OcqKqB3LnxiCnFq1lJ4iy2bThLeV7hYdPgNQN6ESYhMf0oNxwnfF0u8r9DpniaJkrieNuqbGFIZXItTc4UxZqgaBwFRoeNBU12b78AUkTNpI1oVyq0bUvPD+PyA3NVKu3piAh2CaNaXK/oDVvKu/8KxURON23DnXcDLJANiVWnEcSCKGf4WGWjqTWjFZqtLmq6TPxyJnKKaQaDVPR2WK7D5lWs2c654TDq6vBmcq8PoRRv3Gk1kVOF2E0zWTDhr7HNyEou7uOLGw6jGR3e5vkJOegUB0t09UxuoNbq0Ky2Dq3mQXAk7DWpV10xJ4At4lBnG7BAaeJuuYF5xk3oeMNKE52lOIG5DAOFLkol0pwSwIajscqZeE1KnWcgotythZ/gQPTQPiiySW1JAPtHC90s5eKOC8C2iMoa04SXAvB+BYkX4tcyobNLrTBszXbtGKOosDoLWVoTQVNfM2P44HZC9RzytuaQuCcmVU3oFKkVhq1JwNhhdcAzXOY5hOCqnFMBodPiEVz28BYRHcJ4SZ0xmRXDPdnVoMQGDocuJ/XnmAh2tTUDaRZ6vSvOoDqoViuJHanIyZkgq9jZERdjrFkg/zRzHOwwsxbH1dWZC7DspYHFA/EqtCR2NqlYyPxok5TJi8gYHfLPSQHYA00pl4CXb+vmkBxzinzsJnQkO8m1Wbb2y8g4FsCNR5nmHoXg6+Lu6WtvLI+BMuTjcnKnTkZZKhb8l62DZr11D7H3sC2AjbhyRk/evc4o73VW3NqZKLkzZqP+dFRfKY5ZIgiyS3luj7Ov12V/0/Iq+5Ij5Vt1OVACLaI693KTPMGmPxPXl/1kmITLF6bGoFznZz1OVk8vj8K15RqmxPd64lSSPEnMI8SmrTdQLohcxFL3TDJzwIFtEYmOXriQmyPDuRAArleuMuGBuSKYtPUooFwRKdbfN0bYh57ysKahpExYPWFtC2PnibxEz1iUe2uT7QZz5+Wk4bxAL5d19OkMAnZfP4kb529wlBjf9zjVZM8mFjpGjZnyS2W16kthMnOoxhllH3rKwyqRaOf4z0yc+5UGunYhSvYUsVjIzChsX/ewbaLDJDMosK6PboRAp4lvYLnjUOJ4GbbLCZ/hxAzbY3rUK0qbUQKCgjifsXdwR0gyoS4oUFjEjCt3xEObpE8QS3Jvz3urXM4rykgwu3SeSBgrtjYxEk8v70Iu+iglzHW6lBI/We4C2py4G/s1ZTih07kaZQro4I5gJFPVAx7MU0NAmgmTH7B/BmtsHhWXK7L6FFTe4Ve0tqWVeeuyII8NEWkxSv4EY5Qu2OE3LipVCEFlhLHiOh+mT/hT14Y20KCI1FRTAPJkitKc3N/XBcj0E6ekMkXhF8k7g+aTHY20kB8ANCgkdaMUgOFMUbrg37hckj+bkMLkGWaCqMjJRlsbVQI4CkpTATYohdernVjPKwSQE9VFL6frfIqcU0qbivK4cBSUJkCgX9dYsSSLwHRdaThUHJZFohton1tQWsgpb1lcXCbTdICxiOH5cEg+vvi6MmacixOXqYWfBXagiLeKHoq+R1g0j+QkqikBSbCODXTwcmxXFo9DmGGp8g1gOxV5q+igKPwBcXGR7KGfFtCcFZ2+Kkt2k7YrywrkbeiRVRhOtLixB2LeX6GSvoP8zSNGZH6bKCZCwL24Oxlv4VkOf15ZOlIYEPEP8ZiAE3bNUX29F+UMOEYJm1fSq016QAV66i+rNzWZfooEDsP4058hT6AV+YpSBKw948eV/yB/wZIh6J7cC5ssd+XyEf5pIOkYMxT9EnACy2BGSZ1qDvTphc//kT2AEiLwvtzdAr2x/xwJM/SiaaiHO79BUkdltbslAfE3iR9ykCowZkktA/Rcs5HiLcSWHfqk0j8B7ds51pClgoKfKRZgkwLK/itOMUoXSKLt1Ulfb8TTRNI0Ok9UpN6cIfmcvnGt/Kt3MZ5ypWCTAvhvck6P5Ai+EkjoOUmaiWxUe9zHrKJbVo+QOu+gXZhHa8r4apbeDWwI4H8c8iZi0gaSpubqRHWqRE+CBtICcuc582jHfeBQdX6cNIqio5wBPwOpLQmJ/w9ckUqOMOhTFO6gbmiMaiBtgT6iZrjj3qPqfIZ4aFcNGdT7RLB5QlejfZ/JhCkEfWJuJk2yqn0cDtsrDjBPB/Lf5mkBh3bbIY0r9olgc7fQEBSBsgQJh5644tE5nKxqH9k90CuOS3eyVPBVNcLAT5OVUaQFBKU+CYkexJSapW8Co2WTJCwuq+FtkLXFPBJ6nmxJKuxHh5nRuIEvMA+t3Vck+BlKqaD4n8C3f0+ihEUnuUm0+6O8a+YR4ANWwqNREtmnBATQL8wBEhsHKgQ/68A2RcV/dwAPkykFaSItl0lYNY7m8YPJZ8woqq4DrxX95wi/MFihL3swJTh3v9gQFe8cglKUVjA8Zxmk28kGH4Cxq4QuO+gDSsIcHH6F9L+LJGtyhyrlUwPq7qUhPn5/lF5QJsYyiP9W+OgPkIaXG+phH2bg8GPEy8qqfghcB5bnFQnid4RJEyouMuHFnwRQ/wbl8OUM+7SpChkmB3xJumwUEKT+VMZ6XG4IkwUgmq9FaQbVSUu+UzLBwQDtOzG+TMB7b+AYYPa63yBf8if88L1ViXy/FBy2nLB+7QDVVIPRJ2mJ+kWSTxw1jcBhxBV55DO7D4afJwwLCN/+Q6EcJW5Gopx5cSAKUbrBmBU5ywyHpplrFMA9v+68VHcOdbI+/+ukN3UBwZi86M9ittAflMiUM9YBCdIOCtPJQOFwCtoXmwLAtbkNtJ5Tsp4K5Ti51ItVMcGYrLjvk8fAyzlUuXsWm1u5d0BslHYwNo1T3Aav3jN4cgD5/Lo0VFuQblVcIPwamSAHyj/Yrl9B7vxYLuYdBrl/bYiVpfcOjJ9A4TPSrFxmORtNuGoYicXInutigeEq5dhP4yd2/YDpuz226AcYjw0C32P8Pr69e1pqCJbXO+q7KTf9YGSIN5/HYdRy7qddbGKx60lcjsxqS80vILEbB+yf8YYFzwS2wvTh+1gybj7rsMrDQkO0rAxs0NI0hLEynHcldjdp0GMB+r3SUvlEcQp6a5olILG2Zfgll4+L4ZaH15WGcFm6p38xi5IopPqWU+T3jmtdM4u20BinlqtcaLhyeYCL3XGkkLvHhbcS4bwAan1yRY7pCKOwm/NwolPypjys4pi1dFlZ6K4hrV1uIYdmXzgfXuLX58WrPUBfBpvkTQmkJIxu4Ihh3U6ryI7F7VsLTDLkr2Rg2hvIYe1A5COBh2e6L0YpHAfskvNd+6kJYyE2lm9XNa8z1SqSXPcgJpIkuKguDCh0+xa45lsA3/zfx3ss7h+eF5Yb8sgyVNpvbm6RdwuTnlCdCaNsGDFLFE8kfzb0jcrLbsulwtkhJawjY+1WH567f3nx5fmDfc/8IMDaZ7NIuaAjl01zsA74eS+nKIw8DTUfOL3R2nQygUevgQiNg++g3mBgl9oCuhbbhERLi9YuPBPyujiQhpxiwQchu9ASkfJRmsLYTBuZ2v2kApMccuLbD+Dzi9b7xLDKrW+iY+0O+kQWctYybfBtUWgq6QrDGzZmzP1pE4cjMb2bVenbEpC5hay/ISCsth1A3i+ow8qzA5ZugKv9cqOkCseezLdmJq+YuTcysOnKG6GAN3RoRSmC3K4A7MYO3M9xUZXcHVwKPzTJhMkWguOu1YUiP876FdlgErumc+zegG/bAs58/LY6QIRJSkaxnNnZoNxYhh+lLoxs1AxIUE6bUNas/Wtqcq9KQZWqNG4kVCREtvtwZkGl3P4auaRSsk4Kw0gmzU0K6TSK5sB7IV59e9umQAUQX3doi6QT0dcdbO51Rd6nWx/hXHuLvtjpairD2AyaNSDiaRXjUHq+x3lBZ0hl4/1hwJuAIFnfp/nSXZaShQ8OKH2iFmjRixIsvDsKle8b4HxeEU5CkOunePP6zUkPsmddc6ZHxGrjof6aIKxdpWTMh1fp9J9p46BaGwzLQspFSRZ7ph0W5QsjKE5sPMub2Qvz07P96md1J6wThJAwdrAhCmubbaozxkWJrtC/fnBouXWmW/eqpje0xRTWkxLE+1sYeoi4huoWtcRh7RZNwbx/WpSj5MGh59gGTJWiZMt1kr2RwhDJszwJRVhHqBlqdcFPwy6/0Ev6u+vM9+2VcNEvLVnMY7DeRQBrBkO2tyYSa02LxUfj86IguwuPDP7C2tsbrPNaZ8OkC4C0YzGQtjDXAxtrd0Avd7FitttMk2A8IfvcXXqNn6Ox1+SYB7USJV0ukgztZIW6XYS9HpAZ2IBY0y1WB7xPL4sr/Bd07PPjB4dJ2jtMvoH3AaXEC4S04YtooW8X4X67Bmhm7w3R6lt7HDPV2afnF6pH3hVr7cvz0wf2yTX6rVW+Ga3dKAViNG/AwgxLJNVq8uUh45IUSCL9VpPX828uTPRch+h2/WSGLSd8pm3fE+agyeskKWj1hdPe5fA6tmWADbxMwFwgmU5TGSNYdI5X/XTprU1pZG17X6Ddva31TYsQK1FqxEjEI9uVkxwXQIZzYEoHCDLJ6vZeG52D1tZb10yMaPwoRWJkR5r5OO1l7HRtABU+FCSTjdWd1j7S44D93e2YQ3e8mCoxjpkyvp0WM5Iju5CQ8lXdGpgzrF88zO5OczXWHRMzulGiBuQbOcebpocpJ3y+A5vNhYLUsr4KCvilAz+mTozR6dqRT7MZzRP9QhJSHREYEzUXxYrlOA1njI3mQkJu6y+mU4y6MDXWTtsZ2XGcSP5oyJaW2IVisgbMFFNj1jOqZ2gbE7mhH1pQTLEYhWOg3trOC8AYnV8EJyryQDfBHEAx1WK0jaDufo5rwDgWcmmUyMj+mlYwbSgmba6H5lpPrvDXpD/kAHwgSN2iwBXvFqP0i9E6OzvJol7T00oPzEialn7sGz9KBYBwm5hFnmEOeDpUw6cU1yADLbxcCxjARqYcpRFYmlbdH+e4Hoy2GTGNcGIUTbff1ABNA8RKlMyB3ehqzuymXGNHmjOIE8O8o42+kQZSy4VRModjbytFma13LwtjFE9UF761tdurSrPaNmCTKRtjFM/kUzspg7WLGPBAb5iWlNvd0EFpxo8SOb9U5inc4g2ZEVu1V4au3VS/NFeJkjm/WGYQ3+KJhKRQsgLSMnsqdqcxe5RPlu2Ezi+XuX24BrohKbANr93fUQ7Td+CekEmdH9+sm2xmL8Tt70/09DQL8OL61eoH2aZ8pmwnd37NzIfPOUDbw3R+8N5fVacRQ/sMT0zyMBH5vdVYU9k1fUzshbjrB124k6YmnFEuZwrVKNHz45tDtmn17ifNtU+laGWWklErly1HNtnza2d2Bz/eayBMuuZkNT0HzjTVyRkvjFIAmGpoGvqk11H0uKjW4S2qBcqS5bZkHb1kttqOoTzhmgqIsRpLvEY6D69wotNYR7pykhdBnraW0DUZ+7Pv9qkf0Vipphxx0TmaMi/rTrJrWrV8dTJQJP8dxhxIpm6o92OU9aMEL1Q7cabOUTd5YVfNGuqWWgDXqW8teXA4qjwFzZbDmEtFT0WvoR6c+/Vc962ZC1HqvN8/nGUlLfmQc+QrMM1WnyGXssqRoneCblO74LtJjqt3D53yMIth4ScBw/b67W+LvG6/vs1wQwD5cpTOSisvm/bHTrWQ+bj6p/63tcb9WmWtfe9r7Hsx8QRfdTMsCzkXcmp9q8Wyzmi3EqW98q5myV87n8z+Te3P84tHwS9FEcZMMzSz08RTXV/d2WO6pYtsKYyGc6Xyps6m2uJdFfSq3dndZ7w1l4wbRMO8UqYV0PpL7pudgTRXCTED2dvnWut/gXiydei3QAaxBT+MhoSl4uUEY4vlaLhYwnJR1Kms61ej4WQJvEIW95JO3iuH0XCzmKBUzGcR6ha9oBoNT0s1KHvGzVtrKZszX/CMH1Si4XL5lv88/efpP78NxwI="/>
  <text x="512" y="570" text-anchor="middle" fill="#58585a" font-family="Arial, Helvetica, sans-serif" font-size="58" font-weight="700" letter-spacing="1.5">ISOMO PREP CENTER</text>
</svg>
```


---

## FILE: `public/arcade-assets/.gitkeep`

```text


```


---

## FILE: `appdeploy.auth-login.json`

```json
{
  "methods": [
    "google",
    "email"
  ],
  "headline": "Welcome to ISOMO Academy",
  "subtitle": "Sign in with Google or create an account using your email to continue your DET learning journey.",
  "style": {
    "mode": "light",
    "accentColor": "#d9ad58",
    "backgroundColor": "#f5f7f8",
    "panelColor": "#ffffff",
    "textColor": "#173747",
    "fontFamily": "DM Sans, system-ui, sans-serif",
    "borderRadius": 12
  }
}
```
