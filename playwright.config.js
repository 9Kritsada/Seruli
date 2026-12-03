import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests', testMatch: '**/*.spec.js', fullyParallel: true,
  use: { baseURL:'http://127.0.0.1:5178', viewport:{width:1440,height:940}, headless:true, screenshot:'only-on-failure' },
  webServer:{command:'npm run dev -- --port 5178 --strictPort',url:'http://127.0.0.1:5178',reuseExistingServer:!process.env.CI},
});
