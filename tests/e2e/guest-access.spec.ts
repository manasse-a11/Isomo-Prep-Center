import { test, expect } from '@playwright/test';

test('guest can open the public learning library', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome to ISOMO Prep Center' })).toBeVisible();
  await page.getByRole('button', { name: /Use without logging in/i }).click();
  await expect(page.getByRole('heading', { name: /Learn with purpose/i })).toBeVisible();
  await page.getByRole('button', { name: 'Open all sections' }).click();
  await page.locator('.mobile-full-menu .nav-item').filter({ hasText: /Learning library/i }).click();
  await expect(page.getByRole('heading', { name: 'Bring English into every day.' })).toBeVisible();
});

test('guest cannot enter private skill practice', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Use without logging in/i }).click();
  await expect(page.locator('.nav-item').filter({ hasText: /Skill practice/i })).toHaveCount(0);
});
