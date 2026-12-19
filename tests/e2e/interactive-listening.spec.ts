import { expect, test } from '@playwright/test';
import { scenarios } from '../../supabase/functions/isomo-api/interactiveListeningBank.mjs';
import { handleInteractiveListening, listeningReport } from '../../supabase/functions/isomo-api/interactiveListening.mjs';
import { createInteractiveListeningDb } from '../fixtures/interactiveListeningDb.mjs';

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } });

test('learner resumes a conversation, submits a spoken summary and sees the result in both dashboards', async ({ page, context }) => {
  test.setTimeout(100_000);
  await context.grantPermissions(['microphone']);
  const fixture = createInteractiveListeningDb();
  const student = {
    id: 'b0ffaf52-759a-45e2-b915-1d10345052ca', email: 'learner@example.test',
    aud: 'authenticated', role: 'authenticated', user_metadata: { full_name: 'Listening Learner' },
  };
  const teacher = { ...student, id: 'b0ffaf52-759a-45e2-b915-1d10345052cb', email: 'teacher@example.test', user_metadata: { full_name: 'Listening Teacher' } };
  const scenario = scenarios.find(item => item.id === 'equipment-loan')!;
  let role: 'student' | 'teacher' = 'student';
  await page.addInitScript(({ student, teacher }) => {
    const active = localStorage.getItem('e2e-teacher') ? teacher : student;
    const session = { access_token: 'test-token', refresh_token: 'test-refresh', token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, user: active };
    for (const project of ['test-project', 'isomo-e2e']) localStorage.setItem('sb-' + project + '-auth-token', JSON.stringify(session));
  }, { student, teacher });
  await page.route('**/auth/v1/user', route => route.fulfill({ json: role === 'student' ? student : teacher }));
  await page.route('**/functions/v1/isomo-api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.split('/isomo-api')[1];
    if (path.startsWith('/api/interactive-listening')) {
      const json = (data: unknown, status = 200) => ({ json: data, status });
      const fail = (message: string, status = 400) => json({ error: message }, status);
      const response = await handleInteractiveListening({
        route: path, method: request.method(), body: request.postDataJSON(), url, db: fixture.db, user: student,
        token: 'test-token', assessmentUrl: 'http://127.0.0.1:1', json, fail,
      });
      await route.fulfill(response);
      return;
    }
    if (path === '/api/teacher/overview') {
      const reports = [...fixture.rows.values()].map(listeningReport);
      await route.fulfill({ json: { students: [{
        userId: student.id, name: 'Listening Learner', cohort: 'Cohort I', average: 0, skills: {}, assessments: [],
        growth: null, practiceCount: 1, interactiveListeningCompleted: 1, interactiveListeningAttempts: reports,
      }], activities: [], assessments: [] } });
      return;
    }
    const responses: Record<string, unknown> = {
      '/api/access/status': { status: 'approved', role, cohort: 'Cohort I' },
      '/api/profile': { cohort: 'Cohort I' },
      '/api/progress': { progress: { _det_baseline: { skippedAt: '2026-12-01' } } },
      '/api/journey': { stage: 'baseline' },
    };
    await route.fulfill({ json: responses[path] ?? {} });
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Continue learning', exact: true }).click();
  const skill = page.getByRole('button', { name: /Interactive Listening.*conversation in parts/ });
  await skill.click();
  const choice = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: scenario.title }) });
  await choice.getByRole('button', { name: 'Start scenario' }).click();
  await expect(page.getByRole('heading', { name: /Part 1 of 3/ })).toBeVisible();
  await expect(page.getByText(scenario.segments[0].turns[0].text, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Next part' })).toBeDisabled();

  async function listen() {
    const player = page.locator('.il-listen audio');
    await player.evaluate((element: HTMLAudioElement) => { element.playbackRate = 8; return element.play(); });
    await expect.poll(() => player.evaluate((element: HTMLAudioElement) => element.ended)).toBe(true);
  }

  await listen();
  await expect(page.getByText('Listen · 1/3')).toBeVisible();
  await page.getByRole('button', { name: 'Continue to next section' }).click();
  await expect(page.getByRole('dialog')).toContainText('2 conversation part(s)');
  await page.getByRole('button', { name: 'Return to activity' }).click();
  await expect(page.getByRole('heading', { name: /Part 1/ })).toBeVisible();
  await page.getByRole('button', { name: 'Continue to next section' }).click();
  await page.getByRole('button', { name: 'Continue anyway' }).click();
  await skill.click();
  await expect(choice).toContainText('1/3 parts · Incomplete');
  await choice.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByRole('heading', { name: /Part 2 of 3/ })).toBeVisible();
  await listen();
  await page.getByRole('button', { name: 'Next part' }).click();
  await expect(page.getByRole('heading', { name: /Part 3 of 3/ })).toBeVisible();
  await listen();
  await page.getByRole('button', { name: 'Continue to questions' }).click();

  await expect(page.getByText(scenario.questions[0].explanation, { exact: false })).toHaveCount(0);
  const first = scenario.questions[0];
  const wrong = page.getByRole('radio', { name: first.options[(first.answer + 1) % 4], exact: true });
  await wrong.click();
  await expect(wrong).toBeChecked();
  for (const question of scenario.questions) {
    const answer = page.getByRole('radio', { name: question.options[question.answer], exact: true });
    await answer.click();
    await expect(answer).toBeChecked();
  }
  await page.getByRole('button', { name: 'Submit comprehension answers' }).click();
  await expect(page.getByText('Comprehension feedback · 100%')).toBeVisible();
  await expect(page.getByText(scenario.questions[0].explanation, { exact: false })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 850 });
  await expect(page.getByRole('heading', { name: 'Summarise the conversation' })).toBeVisible();
  expect(await page.locator('.il-practice').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);

  await page.getByRole('button', { name: 'Start 90-second timer' }).click();
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.getByText('Recording · 0:01', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await expect(page.getByLabel('Preview your summary recording')).toBeVisible();
  await page.getByRole('button', { name: 'Submit recording' }).click();
  await expect(page.getByRole('heading', { name: 'Summary recording saved' })).toBeVisible();
  await expect(page.getByText('Pending assessment.', { exact: false })).toBeVisible();
  await expect.poll(() => [...fixture.rows.values()][0].recording?.length).toBeGreaterThan(512);
  expect(fixture.rows.size).toBe(1);
  await page.getByRole('button', { name: 'Load saved recording' }).click();
  await expect(page.getByLabel('Play your saved summary')).toBeVisible();

  const menuTrigger = page.getByRole('button', { name: 'Open all sections' });
  if (await menuTrigger.isVisible()) { await menuTrigger.click(); await page.locator('.mobile-full-menu .nav-item').filter({ hasText: 'My dashboard' }).click(); }
  else await page.locator('.sidebar .nav-item').filter({ hasText: 'My dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Interactive Listening practice history' })).toBeVisible();
  await expect(page.getByText(/3\/3 parts · Complete · Comprehension 100% · Summary pending assessment/)).toBeVisible();

  role = 'teacher';
  await page.evaluate(() => localStorage.setItem('e2e-teacher','yes'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  const teacherOverview = page.locator('#teacher-overview');
  await teacherOverview.getByRole('combobox').selectOption('Cohort I');
  await teacherOverview.getByRole('button', { name: 'Details', exact: true }).click();
  await expect(teacherOverview.getByText('1 completed scenarios')).toBeVisible();
  await expect(teacherOverview.getByText(/3\/3 parts · Complete · Comprehension 100% · Summary pending assessment/)).toBeVisible();
});
