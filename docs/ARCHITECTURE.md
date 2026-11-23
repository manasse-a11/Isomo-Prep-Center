# ISOMO architecture

## Runtime overview

```text
Learner / Teacher / Administrator
              |
              v
      React + TypeScript UI
              |
       Supabase Auth session
              |
              v
    Authenticated application API
       (Supabase Edge Function)
              |
       Role / cohort / ownership
             checks
              |
              v
      Supabase PostgreSQL
       + Supabase Storage

Optional Study Coach
       |
       v
Vercel API route -> External model provider
```

## Frontend responsibilities

- `src/App.tsx`: application shell, learner navigation, lesson and assessment flows, home dashboard and account onboarding.
- Feature modules in `src/*.tsx`: SAT, SAT Maths, Study Coach, language learning, games, projects, cohort chat, teacher dashboard, DMS and settings.
- `src/lib.ts`: Supabase browser client and authenticated API request helper.
- `vite.config.ts`: production bundling and vendor chunk boundaries.

Feature modules are loaded on demand to reduce the initial JavaScript payload.

## Server responsibilities

- `supabase/functions/isomo-api/index.ts`: authentication, account approval, cohort-scoped data, assessments, reports, projects, chat, announcements and teacher workflows.
- `supabase/functions/isomo-api/dms-validation.mjs`: shared document/task validation used by the Edge Function and automated tests.
- `api/ai-chat.ts`: optional Study Coach model requests. Provider secrets remain server-side.
- `api/python.py`: optional Python learning service.

## Database access model

The browser uses the publishable/anon key and the signed-in user's access token. Privileged operations use the service-role key only inside the Edge Function. The server must validate the user's account approval, role, cohort, project membership and resource ownership before every privileged read or write.

Tables with RLS enabled but no user policies are intentionally closed to direct browser access when all access is mediated by a protected server route. Never add broad authenticated policies simply to remove a linter notice. If a future feature needs direct client access, design and test least-privilege RLS policies first.

## Portability

A new operator needs their own Supabase, Vercel and GitHub accounts, environment variables, OAuth configuration, storage buckets, DNS and provider settings. The codebase alone is not a complete handover: database backups, storage objects, content licences, OAuth configuration and provider credentials must be transferred or recreated and tested separately.
