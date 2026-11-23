import { test, expect } from '@playwright/test';

test('guest can open the public learning library', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome to ISOMO Prep Center' })).toBeVisible();
  await page.getByRole('button', { name: /Use without logging in/i }).click();
  await expect(page.getByText(/Choose where you want to grow/i)).toBeVisible();
  const libraryLink = page.locator('.nav-item').filter({ hasText: /Learning library/i });
  await libraryLink.click();
  await expect(libraryLink).toHaveAttribute('aria-current', 'page');
});

test('guest cannot enter private skill practice', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Use without logging in/i }).click();
  await page.locator('.nav-item').filter({ hasText: /Skill practice/i }).click();
  await expect(page.getByText(/Create a student account or sign in to practise and save your private progress/i)).toBeVisible();
});
