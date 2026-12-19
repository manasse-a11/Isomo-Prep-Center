# ISOMO : Free Learning & Assessment Platform

ISOMO is a free education platform for learners, teachers and institutions. It brings together English proficiency preparation, SAT preparation, classroom workflows, independent projects and learning progress tools in one application.

## Product principles

- Learner and institutional access remains free.
- No subscriptions, paid plans, advertising or paywalls.
- Learning records are private and role-scoped.
- Study Coach is an optional AI-assisted feature; core lessons, practice and progress workflows should remain usable when external AI services are unavailable.
- Official examination scores are never claimed from ISOMO practice estimates.

## Learning programmes and tools

- Duolingo English Test (DET) preparation
- SAT Reading & Writing and SAT Maths
- Learning Library and vocabulary practice
- Skill checkpoints and mock assessments
- Study Coach
- Language Studio
- Game Zone
- Student progress and learning reports
- Teacher dashboard, cohorts and assignments
- Cohort chat and school announcements
- Projects Lab
- Document Management System

Feature availability is role-controlled. Some administrative tools require an approved teacher or administrator account.

## Technology

- React 19, TypeScript and Vite
- Supabase Auth and PostgreSQL
- Supabase Edge Function for authenticated application APIs
- Vercel for production hosting and API routes
- Node's built-in test runner for shared domain validation
- Playwright browser tests for guest access and public learning flows
- GitHub Actions for automated tests and production builds

## Development

Requirements: Node.js 22 or a supported current LTS release.

```bash
npm install
npm test
npm run test:e2e
npm run build
npm run dev
```

See [Platform operations](docs/PLATFORM_OPERATIONS.md) for environment setup, deployment, security boundaries, backup and ownership-transfer procedures.

See [Identity and access hardening rollout](docs/IDENTITY_AUTH_ROLLOUT.md) for RCIL-LS-SRS-001 requirements, migration, Auth settings, notification worker and release checks.

## Quality assurance

- Automated validation tests live in `tests/*.test.mjs`.
- Manual browser acceptance scenarios live in `tests/tests.json`.
- GitHub Actions runs tests and a production build on every push to `main` and pull request.
- A successful build is not proof that authenticated end-to-end flows have passed. Use separate student, teacher and administrator accounts for acceptance testing.

## Ownership and third-party rights

This repository contains application source code and references to third-party libraries and services. Repository visibility alone does not establish ownership of every bundled asset, font, logo, educational resource, test question or external service. Before an acquisition, compile an IP assignment schedule, original-content provenance records and a third-party licence inventory. Do not add an open-source licence or transfer rights until the relevant ownership and licensing have been reviewed.
