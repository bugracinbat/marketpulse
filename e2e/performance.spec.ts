import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

test('capture browser lab metrics and desktop/mobile workspace evidence',async({page},testInfo)=>{
  await page.goto('/');
  await expect(page.getByRole('table',{name:'Marketplace listings'})).toBeVisible();
  const initial=await page.evaluate(async()=>{
    // Buffered entries are collected before the first user interaction.
    const lcp:number[]=[];let cls=0;
    const supported=PerformanceObserver.supportedEntryTypes;
    const observers:PerformanceObserver[]=[];
    if(supported.includes('largest-contentful-paint')){
      const observer=new PerformanceObserver(list=>{for(const entry of list.getEntries())lcp.push(entry.startTime);});
      observer.observe({type:'largest-contentful-paint',buffered:true});observers.push(observer);
    }
    if(supported.includes('layout-shift')){
      const observer=new PerformanceObserver(list=>{for(const entry of list.getEntries()){const shift=entry as PerformanceEntry&{hadRecentInput:boolean;value:number};if(!shift.hadRecentInput)cls+=shift.value;}});
      observer.observe({type:'layout-shift',buffered:true});observers.push(observer);
    }
    await new Promise(resolve=>setTimeout(resolve,100));observers.forEach(observer=>observer.disconnect());
    const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    return {navigationMs:navigation.duration,domContentLoadedMs:navigation.domContentLoadedEventEnd,observedLcpMs:lcp.length?lcp.at(-1):null,observedLayoutShiftSum:supported.includes('layout-shift')?cls:null};
  });
  await page.getByRole('button',{name:'Pause'}).click();
  await page.getByLabel('Dataset').selectOption('large');
  await expect(page.getByRole('table')).toHaveAttribute('aria-rowcount','1201');
  const region=page.getByRole('region',{name:'Auction listings'});
  const rendered=await region.locator('tbody tr[data-index]').count();
  expect(rendered).toBeLessThan(40);
  await page.screenshot({path:testInfo.outputPath('performance-desktop.png'),fullPage:true,animations:'disabled'});
  const start=performance.now();
  await page.getByRole('textbox',{name:'Search listings'}).fill('MP-2200');
  await expect(region.locator('tbody tr[data-index]')).toHaveCount(1);
  const filterMs=performance.now()-start;
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole('heading',{name:'Market overview'})).toBeVisible();
  const noOverflow=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  expect(noOverflow).toBeTruthy();
  await page.screenshot({path:testInfo.outputPath('performance-mobile.png'),fullPage:true,animations:'disabled'});
  const report={schemaVersion:1,environment:'Playwright Chromium, local synthetic demo',initial,largeDatasetRowsRendered:rendered,filterActionAndAssertionMs:filterMs,mobileNoHorizontalPageOverflow:noOverflow,limitations:'Partial lab observation only; no field CWV, INP, visual diff or Lighthouse score.'};
  await writeFile(testInfo.outputPath('performance-browser.json'),JSON.stringify(report,null,2));
  await testInfo.attach('browser-lab-metrics',{body:JSON.stringify(report,null,2),contentType:'application/json'});
});
