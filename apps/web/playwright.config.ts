import path from 'node:path';
import process from 'node:process';
import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

// Load apps/web/.env first, then optional gitignored local E2E overrides (without clobbering shell vars)
dotenv.config({ path: path.resolve(__dirname, '.env.e2e.local') });
dotenv.config({ path: path.resolve(__dirname, '../../.env.e2e.local') });
dotenv.config({ path: path.resolve(__dirname, '.env') });

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const isLocalTarget =
  baseURL.includes('localhost') || baseURL.includes('127.0.0.1');

const CHROMIUM_MEDIA_ARGS = [
  '--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream',
  '--autoplay-policy=no-user-gesture-required',
];

const REPO_ROOT = path.resolve(__dirname, '../..');
const PW_ARTIFACT_ROOT = path.join(REPO_ROOT, '.playwright');

export default defineConfig({
  testDir: './e2e',
  outputDir: path.join(PW_ARTIFACT_ROOT, 'test-results'),
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: Number(process.env.PLAYWRIGHT_RETRIES ?? 0),
  workers: 1,
  timeout: 75_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [
    ['list'],
    [
      'html',
      {
        outputFolder: path.join(PW_ARTIFACT_ROOT, 'report'),
        open: 'never',
      },
    ],
  ],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    permissions: ['camera', 'microphone', 'clipboard-read', 'clipboard-write'],
    launchOptions: {
      args: CHROMIUM_MEDIA_ARGS,
    },
  },
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
      timeout: 120_000,
    },
    {
      name: 'chromium',
      dependencies: ['setup'],
      testIgnore: /auth\.setup\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        storageState: path.join(PW_ARTIFACT_ROOT, 'auth/user-a.json'),
        permissions: ['camera', 'microphone', 'clipboard-read', 'clipboard-write'],
        launchOptions: {
          args: CHROMIUM_MEDIA_ARGS,
        },
      },
    },
  ],
  ...(isLocalTarget
    ? {
        webServer: {
          command: 'npm run dev',
          url: baseURL,
          reuseExistingServer: true,
          timeout: 120_000,
          cwd: __dirname,
        },
      }
    : {}),
});
