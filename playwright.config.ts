import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir:'e2e', fullyParallel:true, retries:process.env.CI?1:0, use:{baseURL:'http://127.0.0.1:4174',trace:'retain-on-failure',screenshot:'only-on-failure',
    launchOptions:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome']}}],
  webServer:{command:'npm run start',url:'http://127.0.0.1:4174',reuseExistingServer:!process.env.CI,timeout:15000},
});
