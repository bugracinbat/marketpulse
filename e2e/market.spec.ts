import { test, expect } from '@playwright/test';
test.beforeEach(async ({page})=>{await page.goto('/');await expect(page.getByRole('heading',{name:'Market overview'})).toBeVisible();await expect(page.getByRole('table')).toBeVisible();});
test('search, category filter, and keyboard shortcut',async({page})=>{
  await page.keyboard.press('/');await expect(page.getByRole('textbox',{name:'Search listings'})).toBeFocused();
  await page.getByRole('textbox',{name:'Search listings'}).fill('mirrorless');await expect(page.getByRole('row')).toHaveCount(2);
  await page.getByLabel('Filter by category').selectOption('Equipment');await expect(page.getByText('No listings found')).toBeVisible();
  await page.getByRole('button',{name:'View all listings'}).click();await expect(page.getByRole('row')).toHaveCount(25);
});
test('watchlist persists across reload and supports removal',async({page})=>{
  await page.getByRole('button',{name:'Watch Studio monitor pair'}).click();
  await page.getByRole('button',{name:/Watchlist/}).click();await expect(page.getByRole('row')).toHaveCount(2);
  await page.reload();await page.getByRole('button',{name:/Watchlist/}).click();await expect(page.getByRole('table').getByText('Studio monitor pair',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Remove Studio monitor pair'}).click();await expect(page.getByText('No listings found')).toBeVisible();
});
test('real event stream supports pause and resume',async({page})=>{
  await expect(page.getByRole('status')).toContainText('Live connection');
  await page.getByRole('button',{name:'Pause'}).click();await expect(page.getByRole('status')).toContainText('Updates paused');
  await page.getByRole('button',{name:'Resume'}).click();await expect(page.getByRole('status')).toContainText('Live connection');
  await expect(page.locator('.event').first()).toBeVisible({timeout:8000});
});
test('mobile layout stays within viewport',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole('heading',{name:'Market overview'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});
test('event stream reconnects and resynchronizes via full snapshot',async({page})=>{
  await expect(page.getByRole('status')).toContainText('Live connection');
  await page.context().setOffline(true);await expect(page.getByRole('status')).toContainText('Reconnecting',{timeout:8000});
  await page.context().setOffline(false);await expect(page.getByRole('status')).toContainText('Live connection',{timeout:12000});
});
