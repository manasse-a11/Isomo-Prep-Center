# My Dashboard

## Learner view

The learner opens **My dashboard** from Progress in the navigation. It displays assigned pathways, course milestones and outcome-level verification, upcoming course and project deadlines, writing statistics, portfolio-ready work, staff feedback, and revision requests. The next action prioritizes open revisions, then the earliest outstanding deadline, then an unfinished course, and finally DET practice. The earlier practice dashboard remains below the overview.

The existing DET, SAT and language-learning modules are labeled as independent practice. Their practice results and lesson completion are not automatically treated as verified academic outcomes. The overall verified percentage is the number of explicitly staff-verified outcomes divided by all outcomes in the learner's assigned course plans (weighted by number of outcomes, not by course). No assigned outcomes means the percentage is unavailable, rather than 0%.

## Staff workflow

1. In Teacher dashboard, select a cohort (teachers can only edit students who have joined a class they own; admins can edit any approved learner) and open a learner's Details in the growth tracker.
2. In Student dashboard course plans, add a course with a pathway, course title, milestone, optional due date, and at least one outcome. Set the destination to the learning module the learner should open.
3. Verify individual outcomes only after checking evidence. Set feedback and an open revision request when appropriate; clear the request after the revision is accepted.
4. Optionally specify a writing target and title/link to a portfolio-ready artifact. Only enter work genuinely approved for the learner's portfolio; use approved private-access links where appropriate. Save the plan.

Existing study-submission staff reviews appear independently in the integrated feedback pane. Project deadlines are pending dated tasks for the learner's own or joined projects, restricted to unassigned tasks or tasks assigned to the learner.

## Writing metrics

- Total words includes saved Writing responses in past DET assessment reports and newly recorded standalone DET writing practice. Labels added by the report formatting are excluded.
- Target is the sum of positive word targets on assigned course plans. No assigned target displays an unavailable value.
- Pace uses words and elapsed task time from writing attempts with recorded durations only. Historical responses without timing contribute to words, but not pace. Duration includes time spent in the task and is not an active keystroke measure.
- Standalone practice prior to this change did not record word totals. External writing and writing in other tools are not inferred or fabricated.

## Deployment and access

Apply `supabase/migrations/20261221210000_student_dashboard_courses.sql` before deploying the updated `isomo-api` Edge Function and frontend. This creates a private, staff-managed table whose rows cascade on account deletion. It grants no direct browser access. The dashboard endpoint always reads the authenticated learner's own records; the course-management endpoint checks approved student status, staff role and membership in a class owned by the teacher (or admin access) before reading or updating course plans. It never trusts a student-supplied identity for the learner dashboard.

The release uses class ownership rather than self-selected cohort membership for teacher authorization. Course plans require staff setup; there is no fabricated sample course data in production.

## Local checks

- `node node_modules/typescript/bin/tsc --noEmit`
- `node --test tests/*.test.mjs`
- `node node_modules/vite/bin/vite.js build`
- `node node_modules/@playwright/test/cli.js test tests/e2e/student-dashboard.spec.ts`

The dashboard is loaded through the existing lazy import in `App.tsx`. The new overview and its stylesheet are not loaded in the initial application entry chunk. Browser acceptance tests cover staff-assigned paths, the outcome percentage, writing targets, actionable revision feedback, portfolio artifacts, empty/error states, and horizontal overflow at 360, 768 and 1440 pixels.
