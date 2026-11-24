import { test, expect } from '@playwright/test';

test('guest can open the public learning library', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome to ISOMO Prep Center' })).toBeVisible();
  await page.getByRole('button', { name: /Use without logging in/i }).click();
  await expect(page.getByRole('heading', { name: /Learn with purpose/i })).toBeVisible();
  const libraryLink = page.locator('.nav-item').filter({ hasText: /Learning library/i });
  await libraryLink.click();
  await expect(libraryLink).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Bring English into every day.' })).toBeVisible();
});

test('guest cannot enter private skill practice', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Use without logging in/i }).click();
  await expect(page.locator('.nav-item').filter({ hasText: /Skill practice/i })).toHaveCount(0);
});
