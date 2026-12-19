import { expect, test } from '@playwright/test';
import { questions } from '../../supabase/functions/isomo-api/listenTypeBank.mjs';
import { handleListenType } from '../../supabase/functions/isomo-api/listenTypeApi.mjs';
import { createListenTypeDb } from '../fixtures/listenTypeDb.mjs';

test('approved learner completes dictation with real audio and reviews saved practice history', async ({ page }) => {
  test.setTimeout(60_000);
  const user = {
    id: 'b0ffaf52-759a-45e2-b915-1d10345052ca',
    email: 'learner@example.test',
    aud: 'authenticated',
    role: 'authenticated',
    user_metadata: { full_name: 'Test Learner' },
  };
  const fixture = createListenTypeDb();
  const initialProgress = { _det_baseline: { skippedAt: '2026-12-01' } };
  let savedProgress: Record<string, unknown> = initialProgress;
  let submitRequests = 0;
  let microphoneRequests = 0;
  await page.exposeFunction('recordMediaRequest', () => { microphoneRequests++; });
  await page.addInitScript(({ user }) => {
    navigator.mediaDevices.getUserMedia = () => {
      void (window as typeof window & { recordMediaRequest: () => void }).recordMediaRequest();
      return Promise.reject(new Error('Unexpected media permission request'));
    };
    const session = {
      access_token: 'test-token',
      refresh_token: 'test-refresh',
      token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 3_600,
      expires_in: 3_600,
      user,
    };
    for (const project of ['isomo-e2e', 'test-project']) {
      localStorage.setItem('sb-' + project + '-auth-token', JSON.stringify(session));
    }
  }, { user });

  await page.route('**/auth/v1/user', route => route.fulfill({ json: user }));
  await page.route('**/functions/v1/isomo-api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split('/isomo-api')[1];
    if (path.startsWith('/api/listen-type/')) {
      const json = (data: unknown, status = 200) => ({ json: data, status });
      const fail = (message: string, status = 400) => json({ error: message }, status);
      const body = request.postDataJSON();
      const response = await handleListenType({ route: path, method: request.method(), body, db: fixture.db, user, secret: 'browser-test', json, fail });
      if (path.endsWith('/submit') && ++submitRequests === 1) {
        // Drop the first HTTP response after the server has committed the attempt.
        await route.abort('connectionreset');
      } else await route.fulfill(response);
      return;
    }
    if (path === '/api/progress') {
      if (request.method() === 'POST') savedProgress = { ...savedProgress, ...request.postDataJSON().progress };
      await route.fulfill({ json: { progress: savedProgress } });
      return;
    }
    const payloads: Record<string, unknown> = {
      '/api/access/status': { status: 'approved', role: 'student', cohort: 'Cohort I' },
      '/api/profile': { cohort: 'Cohort I' },
      '/api/journey': { stage: 'baseline' },
    };
    await route.fulfill({ json: payloads[path] || {} });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Continue learning', exact: true }).click();
  const listening = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Listening', exact: true }) });
  await expect(listening.getByRole('button', { name: /Listen and Type/ })).toBeVisible();
  await expect(page.getByText('Listen, Then Speak', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Read, Then Speak', { exact: true })).toBeVisible();
  await listening.getByRole('button', { name: /Listen and Type/ }).click();

  const reference = questions[0].reference;
  await expect(page.getByRole('heading', { name: 'Listen and Type', exact: true })).toBeVisible();
  await expect(page.getByText('Question 1 of 4')).toBeVisible();
  await expect(page.getByText(reference, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Submit Answer' })).toBeDisabled();

  const play = page.getByRole('button', { name: 'Play', exact: true });
  const replay = page.getByRole('button', { name: 'Replay', exact: true });
  await expect(replay).toBeDisabled();
  await play.click();
  await expect(page.getByText('Playing audio…')).toBeVisible();
  await expect(page.getByText('1 play remaining')).toBeVisible({ timeout: 12_000 });
  expect(await page.locator('.dictation-player audio').evaluate((audio: HTMLAudioElement) => audio.duration)).toBeGreaterThan(1);
  await replay.click();
  await expect(page.getByText('0 plays remaining')).toBeVisible({ timeout: 12_000 });
  await expect(play).toBeDisabled();
  await expect(replay).toBeDisabled();

  const answer = page.getByRole('textbox', { name: 'Your transcription' });
  await answer.fill('A draft');
  await expect(page.getByText('2 words', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear Answer' }).click();
  await expect(answer).toBeEmpty();
  await expect(page.getByRole('button', { name: 'Submit Answer' })).toBeDisabled();
  await answer.fill(reference);
  await page.getByRole('button', { name: 'Submit Answer' }).click();
  await expect(page.getByRole('alert')).toContainText('could not be confirmed');
  await expect(page.getByRole('heading', { name: 'Correct transcription' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry submission' }).click();
  await expect(page.getByRole('heading', { name: 'Practice accuracy · 100%' })).toBeVisible();
  await expect(page.getByText(reference, { exact: true })).toHaveCount(2);
  expect(fixture.rows.size).toBe(1);
  await expect.poll(() => savedProgress['listen-type']).toBe(100);

  await page.getByRole('button', { name: 'Next Question' }).click();
  await expect(page.getByText('Question 2 of 4')).toBeVisible();
  await expect(page.getByText('2 plays remaining')).toBeVisible();
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(answer).toBeVisible();
    expect(await page.locator('.dictation-card').evaluate(card => card.scrollWidth <= card.clientWidth)).toBe(true);
  }
  await play.click();
  const audio = await page.locator('.dictation-player audio').elementHandle();
  await page.getByRole('button', { name: 'All skills' }).click();
  await expect(page.getByRole('heading', { name: 'Practise with intention.' })).toBeVisible();
  expect(await audio?.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);
  expect(microphoneRequests).toBe(0);

  const menuTrigger = page.getByRole('button', { name: 'Open all sections' });
  if (await menuTrigger.isVisible()) { await menuTrigger.click(); await page.locator('.mobile-full-menu .nav-item').filter({ hasText: 'My dashboard' }).click(); }
  else await page.locator('.sidebar .nav-item').filter({ hasText: 'My dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Listen and Type practice history' })).toBeVisible();
  await expect(page.getByText('A2 · 100% accuracy', { exact: true })).toBeVisible();
});
