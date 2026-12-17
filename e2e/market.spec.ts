import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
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

test('large inventory virtualizes rows and provides paginated access',async({page})=>{
  await page.getByLabel('Dataset').selectOption('large');
  await expect(page.getByRole('table')).toHaveAttribute('aria-rowcount','1201');
  const region=page.getByRole('region',{name:'Auction listings'});
  const dataRows=region.locator('tbody tr[data-index]');
  expect(await dataRows.count()).toBeLessThan(40);
  await region.evaluate(el=>el.scrollTop=el.scrollHeight);
  await expect.poll(async()=>Number(await dataRows.last().getAttribute('data-index'))).toBeGreaterThan(1180);
  await page.getByLabel('Table view').selectOption('pages');
  await expect(dataRows).toHaveCount(50);
  await page.getByRole('button',{name:'Next page'}).click();
  await expect(page.getByText('Page 2 of 24')).toBeVisible();
  await expect(dataRows.first()).toHaveAttribute('data-index','50');
  await page.getByRole('textbox',{name:'Search listings'}).fill('MP-2200');
  await expect(dataRows).toHaveCount(1);
});
test('standard dashboard and large paginated table pass axe checks',async({page})=>{
  const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(results.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
  await page.getByLabel('Dataset').selectOption('large');
  await expect(page.getByRole('table')).toHaveAttribute('aria-rowcount','1201');
  const virtual=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(virtual.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
  await page.getByLabel('Table view').selectOption('pages');
  const large=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(large.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
});

test('user can submit a simulated bid',async({page})=>{
  await page.goto('/');
  await page.getByRole('textbox',{name:'Search listings'}).fill('MP-1001');
  await page.getByRole('button',{name:'Bid on Studio monitor pair'}).click();
  const form=page.getByRole('form',{name:'Simulated bid'});
  await expect(form).toBeVisible();
  const input=form.getByRole('spinbutton');
  const initial=Number(await input.inputValue());
  await input.fill(String(initial+100));
  await form.getByRole('button',{name:'Submit simulated bid'}).click();
  await expect(form.getByRole('status')).toContainText('Simulated bid accepted');
});

test('activity panel loads the separately built remote and uses the shared React runtime',async({page})=>{
  await expect(page.locator('[data-module="federated-activity"]')).toBeVisible();
  const remoteRequests=await page.evaluate(()=>performance.getEntriesByType('resource').map(entry=>entry.name));
  expect(remoteRequests.some(url=>url.includes('/remotes/activity/remoteEntry.js'))).toBeTruthy();
  await expect(page.locator('[data-module="federated-activity"] .event').first()).toBeVisible({timeout:8000});
});
test('a missing activity remote preserves the marketplace and local event feed',async({page})=>{
  await page.route('**/remotes/activity/**',route=>route.abort());
  await page.reload();
  await expect(page.locator('[data-module="local-fallback"]')).toBeVisible({timeout:15000});
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('textbox',{name:'Search listings'}).fill('MP-1001');
  await expect(page.getByRole('row')).toHaveCount(2);
});

test('remote owns its interactive state and renders host-provided events',async({page})=>{
  await page.route('**/api/snapshot?dataset=standard',async route=>{
    const response=await route.fetch();
    const snapshot=await response.json();
    snapshot.events=Array.from({length:12},(_,i)=>({id:Date.now()-i,listingId:'MP-1001',title:'Remote contract fixture '+i,amount:200-i,at:Date.now()-i*1000}));
    await route.fulfill({response,json:snapshot});
  });
  await page.route('**/api/events?dataset=standard',route=>route.abort());
  await page.reload();
  const panel=page.locator('[data-module="federated-activity"]');
  await expect(panel.locator('.event')).toHaveCount(8);
  await panel.getByRole('button',{name:'Show all recent bids'}).click();
  await expect(panel.locator('.event')).toHaveCount(12);
  await panel.getByRole('button',{name:'Show fewer bids'}).click();
  await expect(panel.locator('.event')).toHaveCount(8);
});
test('standalone remote preview runs without the host shell',async({page})=>{
  await page.goto('/remotes/activity/');
  const panel=page.locator('[data-module="federated-activity"]');
  await expect(panel.locator('.event')).toHaveCount(8);
  await panel.getByRole('button',{name:'Show all recent bids'}).click();
  await expect(panel.locator('.event')).toHaveCount(12);
  await expect(page.getByRole('heading',{name:'Market overview'})).toHaveCount(0);
});
