import { test, expect } from '@playwright/test';

test('invite-only entry disables public signup and opens readable legal text', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name:'Create account', exact:true })).toHaveCount(0);
  await expect(page.getByRole('button', { name:'Sign in with email' })).toBeVisible();
  await expect(page.getByRole('button', { name:'Forgot password?' })).toBeVisible();
  await expect(page.getByText(/invitation only/i)).toBeVisible();
  const [doc] = await Promise.all([context.waitForEvent('page'), page.getByRole('link',{name:'Terms',exact:true}).click()]);
  await expect(doc.getByRole('heading',{name:'ISOMO Prep Center Terms of Service'})).toBeVisible();
  await doc.close();
});

for(const mode of ['Light','Mild','Dark']) test(`${mode} mode has visible desktop navigation and usable touch controls`,async({page})=>{
  await page.setViewportSize({width:1440,height:900}); await page.goto('/');
  await page.getByRole('button',{name:mode,exact:true}).click();
  await page.getByRole('button',{name:/Use without logging in/i}).click();
  const sidebar=page.locator('.sidebar'); await expect(sidebar).toBeVisible();
  const link=sidebar.getByRole('button',{name:'Learning library',exact:true});
  const bounds=await link.boundingBox(); expect(bounds?.height).toBeGreaterThanOrEqual(48);
  await link.click(); await expect(link).toHaveAttribute('aria-current','page');
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1); expect(overflow).toBe(false);
  await sidebar.getByRole('button',{name:'Settings'}).click();
  await expect(page.getByRole('link',{name:'Privacy',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Terms',exact:true})).toBeVisible();
});

test('mobile navigation fits the viewport',async({page})=>{
  await page.setViewportSize({width:390,height:844}); await page.goto('/');
  await page.getByRole('button',{name:/Use without logging in/i}).click();
  await page.getByRole('button',{name:'Open all sections'}).click();
  const menu=page.locator('.mobile-full-menu'); await expect(menu).toBeVisible();
  const bounds=await menu.boundingBox(); expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(390);
  await menu.getByRole('button',{name:'Close menu'}).click(); await expect(menu).toHaveCount(0);
});
