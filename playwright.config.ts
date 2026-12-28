import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.pw.ts',
  outputDir: '.local/browser-tests',
  timeout: 60_000,
  workers: 1,
  expect: { timeout: 10000 },
  use: {
    baseURL: process.env.HELIX_TEST_URL || 'http://localhost:3000',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
    { name: 'tablet', use: { viewport: { width: 820, height: 1050 }, isMobile: true, hasTouch: true } },
  ],
})
