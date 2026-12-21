# ISOMO platform operations and transfer guide

## Product policy

ISOMO learner and institutional access is free. The application must not add subscriptions, paid tiers, advertising, transaction fees or paywalls. Hosting, database, storage, email and optional AI infrastructure may still create operating costs for the platform owner; keep providers replaceable and document those costs for a future owner.

## Repository and deployment

- Source repository: https://github.com/manasse-a11/Isomo-Prep-Center
- Production application: https://isomo-det-prep.vercel.app
- Vercel project: `isomo-det-prep` (team: `manasse-a11`; https://vercel.com/manasse-a11/isomo-det-prep)
- Production branch: `main`
- Frontend framework: React, TypeScript and Vite
- Data and authentication: Supabase
- Server endpoints: Supabase Edge Function `isomo-api` and Vercel API routes
- Deployable Edge Function source: `supabase/functions/isomo-api/`

The previous `isomo-det-prep` repository/project is not the production source of truth. Use the repository and project listed above for future changes and releases.

A new owner should first create their own GitHub, Vercel and Supabase accounts, then transfer or recreate the project resources. Never hand over personal passwords or commit secrets to the repository.

## Learning coverage

- DET preparation covers the 13 current task families. ISOMO practice results are not official DET scores.
- SAT preparation includes SAT Reading & Writing, SAT Maths, original ISOMO practice questions and worked explanations. ISOMO practice results are not official College Board scores.
- Language Studio generates 100 levels of 20 distinct translated entries for each of five languages: Kinyarwanda, Swahili, French, Spanish and Mandarin Chinese. Mandarin learner-facing vocabulary is presented in Pinyin/Latin script.
- The language vocabulary data is sourced from the Multilingualism dataset by MethodoxTech; the in-app attribution identifies its CC BY-SA 4.0 licence and notes that machine-assisted translations require local review.
- Student progress and learning reports, teacher/class workflows, cohort chat, announcements, projects and document management are part of the platform.

## Local development and quality checks

Use Node.js 22 or a supported current LTS release.

```bash
npm install
npm test
npm run test:e2e
npm run build
npm run dev
```

- `npm test` runs the Node built-in test runner against shared validation rules.
- `npm run test:e2e` runs Playwright browser checks against `BASE_URL` (defaults to the production URL).
- `npm run build` compiles the production frontend.
- The GitHub Actions workflow runs tests and the production build on pushes to `main` and pull requests.

The manual end-to-end scenarios in `tests/tests.json` are the acceptance checklist. They still require browser testing with separate student, teacher and administrator accounts; the unit tests do not replace those tests. A successful Vercel build is not proof that every authenticated workflow has passed acceptance testing.

## Server configuration

Configure secrets in the relevant provider dashboard, not in frontend source files.

### Supabase Edge Function secrets

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — server only; never expose this to a browser
- `ISOMO_ADMIN_EMAIL` — administrator identity used for initial platform administration

The Edge Function currently retains the original administrator email as a compatibility fallback if `ISOMO_ADMIN_EMAIL` is not set. Before transferring the platform, set this secret to the buyer's designated administrator account and test approval/rejection from that account.

### Vercel environment variables

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_SUPABASE_FUNCTION_URL`
- `GEMINI_API_KEY` (optional Study Coach provider key; server-side only)
- `GEMINI_MODEL` (optional primary model override)
- `GEMINI_FALLBACK_MODEL` (optional fallback model override)

The AI provider is optional to the core learning platform. Core lessons, local practice, saved progress, class workflows and project work should remain usable if an AI provider is unavailable. Do not describe AI-generated feedback as an official DET or SAT score.

## Data access and security model

- Browser clients use only the Supabase publishable/legacy anon key.
- The service-role key is used only inside trusted server code.
- Student records are scoped to the authenticated learner and authorised teaching workflows.
- Document Management, announcements, cohort chat and project records are served through authenticated server routes where the server checks the account role before using privileged database access.
- Several tables intentionally have RLS enabled with no direct user policies. They must remain inaccessible through the public Data API unless a future implementation adds reviewed, least-privilege policies. Do not "fix" these warnings by granting broad authenticated access.
- Any new server route using the service role must verify the caller's identity, approval status, role, ownership and cohort before reading or changing records.

## DMS endpoints

- `GET /api/dms` — approved teachers and administrators only
- `POST /api/dms/documents` — create or update a document
- `POST /api/dms/documents/delete` — delete a document
- `POST /api/dms/tasks` — create a task
- `POST /api/dms/tasks/update` — update task progress
- `POST /api/dms/tasks/delete` — delete a task

Input validation is shared with automated tests in `supabase/functions/isomo-api/dms-validation.mjs`.

## Backups and buyer handover

Before any ownership transfer:
1. Export the database schema and take a verified database backup.
2. Export Storage object inventories and confirm file ownership/licensing.
3. Rotate all Supabase, Vercel, Google and other provider credentials.
4. Transfer the GitHub repository and deployment project to the buyer's organisation.
5. Replace the administrator email secret and test account approvals.
6. Verify OAuth redirect URLs, custom domains, email settings, scheduled jobs and external integrations.
7. Run automated tests, the full browser acceptance checklist and a restore test.
8. Provide a software bill of materials, third-party licence inventory, content provenance records and an IP assignment/ownership schedule.

A successful build or deployment is not proof that every signed-in workflow has passed acceptance testing.
