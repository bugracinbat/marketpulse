import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
test('protected demo supports viewer and bidder role flows, logout and cookie security',async({page})=>{
  const key=()=>randomBytes(32).toString('hex');
  const viewer=key(),bidder=key();
  const port=4180;
  const child=spawn(process.execPath,['server/index.ts'],{env:{...process.env,PORT:String(port),AUTH_MODE:'required',AUTH_SESSION_SECRET:key(),AUTH_VIEWER_KEY:viewer,AUTH_BIDDER_KEY:bidder,AUTH_OPERATOR_KEY:key(),SIMULATE_BIDS:'0',DATABASE_URL:'',REDIS_URL:''},stdio:['ignore','pipe','inherit']});
  const exited=once(child,'exit');
  try{
    await Promise.race([once(child.stdout,'data'),exited.then(()=>{throw new Error('Protected server exited');})]);
    await page.goto('http://127.0.0.1:'+port);
    await expect(page.getByRole('heading',{name:'Sign in to MarketPulse'})).toBeVisible();
    const a11y=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
    expect(a11y.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
    await page.getByLabel('Access key').fill(viewer);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Market overview'})).toBeVisible();
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByRole('button',{name:/^Bid on /})).toHaveCount(0);
    await expect(page.locator('[data-module="federated-activity"]')).toBeVisible();
    expect(await page.evaluate(()=>document.cookie)).not.toContain('marketpulse_session');
    expect((await page.context().cookies()).find(c=>c.name==='marketpulse_session')?.httpOnly).toBe(true);
    await page.getByRole('button',{name:'Sign out'}).click();
    await expect(page.getByRole('heading',{name:'Sign in to MarketPulse'})).toBeVisible();
    await page.getByLabel('Role').selectOption('bidder');
    await page.getByLabel('Access key').fill(bidder);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByRole('textbox',{name:'Search listings'}).fill('MP-1001');
    await page.getByRole('button',{name:'Bid on Studio monitor pair'}).click();
    await page.getByRole('button',{name:'Submit simulated bid'}).click();
    await expect(page.getByRole('form',{name:'Simulated bid'}).getByRole('status')).toContainText('Simulated bid accepted');
    await page.getByRole('button',{name:'Sign out'}).click();
    await expect(page.getByRole('heading',{name:'Sign in to MarketPulse'})).toBeVisible();
    expect((await page.request.get('http://127.0.0.1:'+port+'/api/snapshot')).status()).toBe(401);
  }finally{child.kill();await exited;}
});
