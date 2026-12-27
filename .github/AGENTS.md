# ISOMO Prep Center coding-agent rules

These instructions apply to automated coding agents and contributors working in this repository.

## Non-negotiable approval boundary
- Never commit directly to `main`, merge a pull request, or deploy to production.
- Work on a dedicated feature branch and open a pull request targeting `main`.
- The project owner reviews the problem, explanation, changed files, diff, and test evidence before deciding.
- Treat a pull request as a proposal, not permission to ship it.
- Never enable auto-merge.

## Before changing code
- Read the relevant implementation, tests, and operational documentation.
- Identify the user-visible problem and reproduce it where practical.
- Keep changes narrow; avoid unrelated refactors and dependency additions.
- Preserve existing React, Vite, Vercel, and Supabase architecture unless the owner explicitly approves a redesign.

## Safety and data
- Never expose, print, commit, or copy secrets, tokens, service-role keys, private learner data, or production records.
- Never weaken authentication, authorization, row-level security, cohort checks, or server-side validation to make a test pass.
- Do not run load tests, destructive tests, migrations, bulk writes, or production data mutations against production.
- Use mocks, fixtures, and isolated test data. Ask for approval before any schema or production configuration change.
- Do not add paid services, paid APIs, or usage-based AI services without explicit approval.

## Verification
- Run the narrowest relevant tests, then `npm test` and `npm run build` when practical.
- Run `npm run test:e2e` when browser behavior is affected and the environment supports it.
- Do not claim a test passed unless its command completed successfully.
- Clearly list tests not run, environment limitations, and remaining risks.

## Pull-request report
Every PR must explain:
1. The observed problem and how to reproduce it.
2. Root cause, or clearly label it as a hypothesis.
3. Exact files and behavior changed.
4. Before/after behavior.
5. Commands run and their actual results.
6. Risks, limitations, and rollback approach.
7. Whether any database, secret, permission, or paid-service change is involved.

Keep changes reviewable and do not bundle unrelated fixes.
