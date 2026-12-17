import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test.beforeEach(async({page})=>{await page.goto('/');await expect(page.getByRole('table',{name:'Marketplace listings'})).toBeVisible();});
test('customized views persist and restore filters, density, and real table columns',async({page})=>{
  await page.getByRole('textbox',{name:'Search listings'}).fill('mirrorless');
  await page.getByText('Customize table and saved views',{exact:true}).click();
  await page.getByLabel('Row density').selectOption('compact');
  await page.getByRole('checkbox',{name:'Category',exact:true}).uncheck();
  await page.getByRole('textbox',{name:'View name'}).fill('Camera desk');
  await page.getByRole('button',{name:'Save view',exact:true}).click();
  await expect(page.getByRole('columnheader',{name:'Category'})).toHaveCount(0);
  await expect(page.getByRole('region',{name:'Auction listings'})).toHaveClass(/density-compact/);
  await page.reload();
  await page.getByText('Customize table and saved views',{exact:true}).click();
  await page.getByRole('button',{name:'Reset layout'}).click();
  await expect(page.getByRole('columnheader',{name:'Category'})).toBeVisible();
  await page.getByRole('button',{name:'Apply view Camera desk'}).click();
  await expect(page.getByRole('textbox',{name:'Search listings'})).toHaveValue('mirrorless');
  await expect(page.getByRole('row')).toHaveCount(2);
  await expect(page.getByRole('columnheader',{name:'Category'})).toHaveCount(0);
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
  await page.getByRole('button',{name:'Delete view Camera desk'}).click();
  await expect(page.getByRole('button',{name:'Apply view Camera desk'})).toHaveCount(0);
});
test('pending bid is distinct from confirmed state and disappears on rejection',async({page})=>{
  await page.getByRole('button',{name:'Pause'}).click();
  await page.getByRole('textbox',{name:'Search listings'}).fill('MP-1001');
  await page.getByRole('button',{name:'Bid on Studio monitor pair'}).click();
  const form=page.getByRole('form',{name:'Simulated bid'});
  const price=await page.locator('.money').innerText();
  const amount=Number(await form.getByRole('spinbutton').inputValue())+100;
  await form.getByRole('spinbutton').fill(String(amount));
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/bids?dataset=standard',async route=>{await gate;await route.fulfill({status:409,json:{error:'Bid must exceed the current price.'}});});
  try{
    await form.getByRole('button',{name:'Submit simulated bid'}).click();
    await expect(page.locator('.pending-bid')).toContainText('Pending');
    await expect(form.getByRole('status')).toContainText('Awaiting server confirmation');
    await expect(page.locator('.money')).toContainText(price.split('\n')[0]);
    await expect(page.getByLabel('Dataset')).toBeDisabled();
  }finally{release();}
  await expect(form.getByRole('status')).toContainText('Bid must exceed');
  await expect(page.locator('.pending-bid')).toHaveCount(0);
  await expect(page.locator('.money')).toHaveText(price,{useInnerText:true});
  await expect(page.getByLabel('Dataset')).toBeEnabled();
});
