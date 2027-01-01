/* eslint-disable react-hooks/rules-of-hooks */
import fs from 'node:fs';
import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { CleanupRegistry } from './api-client';
import {
  ADMIN_STORAGE_STATE,
  E2E_CONFIG,
  readSessionMeta,
  USER_B_STORAGE_STATE,
  USER_C_STORAGE_STATE,
  type E2ESessionMeta,
} from './env';

export interface BugFinding {
  kind: 'pageerror' | 'api-5xx';
  detail: string;
}

export interface E2EFixtures {
  e2eMeta: E2ESessionMeta;
  cleanup: CleanupRegistry;
  bugFindings: BugFinding[];
  openUserBPage: () => Promise<{ context: BrowserContext; page: Page }>;
  openUserCPage: () => Promise<{ context: BrowserContext; page: Page }>;
  openAdminPage: () => Promise<{ context: BrowserContext; page: Page } | null>;
  openUnauthedPage: () => Promise<{ context: BrowserContext; page: Page }>;
}

function attachBugDetectors(page: Page, findings: BugFinding[], label: string): void {
  page.on('pageerror', (err) => {
    findings.push({
      kind: 'pageerror',
      detail: `[${label}] Uncaught pageerror on ${page.url()}: ${err.message}`,
    });
  });

  page.on('response', (res) => {
    const url = res.url();
    if (
      res.status() >= 500 &&
      (url.includes('/api/v1/') || url.startsWith(E2E_CONFIG.baseURL))
    ) {
      findings.push({
        kind: 'api-5xx',
        detail: `[${label}] HTTP ${res.status()} ${res.request().method()} ${url}`,
      });
    }
  });
}

async function createIsolatedContext(
  browser: Browser,
  storageState?: string | { cookies: []; origins: [] }
): Promise<BrowserContext> {
  return browser.newContext({
    baseURL: E2E_CONFIG.baseURL,
    viewport: { width: 1440, height: 900 },
    permissions: ['camera', 'microphone'],
    ...(storageState ? { storageState } : {}),
  });
}

export const test = base.extend<E2EFixtures>({
  bugFindings: [
    async ({ page }, use, testInfo) => {
      const findings: BugFinding[] = [];
      attachBugDetectors(page, findings, 'userA');

      await use(findings);

      if (findings.length > 0 && testInfo.status === 'passed') {
        const summary = findings
          .map((f) => `- (${f.kind}) ${f.detail}`)
          .join('\n');
        throw new Error(
          `Test passed assertions but triggered runtime/server bugs:\n${summary}`
        );
      }
    },
    { auto: true },
  ],

  e2eMeta: async ({}, use) => {
    await use(readSessionMeta());
  },

  cleanup: async ({}, use) => {
    const registry = new CleanupRegistry();
    try {
      await use(registry);
    } finally {
      await registry.runAll();
    }
  },

  openUserBPage: async ({ browser, bugFindings }, use) => {
    const createdContexts: BrowserContext[] = [];
    await use(async () => {
      if (!fs.existsSync(USER_B_STORAGE_STATE)) {
        throw new Error(
          `Missing ${USER_B_STORAGE_STATE}. Run Playwright setup first.`
        );
      }
      const context = await createIsolatedContext(browser, USER_B_STORAGE_STATE);
      createdContexts.push(context);
      const page = await context.newPage();
      attachBugDetectors(page, bugFindings, 'userB');
      return { context, page };
    });
    for (const ctx of createdContexts) {
      await ctx.close().catch(() => undefined);
    }
  },

  openUserCPage: async ({ browser, bugFindings }, use) => {
    const createdContexts: BrowserContext[] = [];
    await use(async () => {
      if (!fs.existsSync(USER_C_STORAGE_STATE)) {
        throw new Error(
          `Missing ${USER_C_STORAGE_STATE}. Run Playwright setup first.`
        );
      }
      const context = await createIsolatedContext(browser, USER_C_STORAGE_STATE);
      createdContexts.push(context);
      const page = await context.newPage();
      attachBugDetectors(page, bugFindings, 'userC');
      return { context, page };
    });
    for (const ctx of createdContexts) {
      await ctx.close().catch(() => undefined);
    }
  },

  openAdminPage: async ({ browser, bugFindings }, use) => {
    const createdContexts: BrowserContext[] = [];
    await use(async () => {
      if (!E2E_CONFIG.admin || !fs.existsSync(ADMIN_STORAGE_STATE)) {
        return null;
      }
      const context = await createIsolatedContext(browser, ADMIN_STORAGE_STATE);
      createdContexts.push(context);
      const page = await context.newPage();
      attachBugDetectors(page, bugFindings, 'admin');
      return { context, page };
    });
    for (const ctx of createdContexts) {
      await ctx.close().catch(() => undefined);
    }
  },

  openUnauthedPage: async ({ browser, bugFindings }, use) => {
    const createdContexts: BrowserContext[] = [];
    await use(async () => {
      const context = await createIsolatedContext(browser, {
        cookies: [],
        origins: [],
      });
      createdContexts.push(context);
      const page = await context.newPage();
      attachBugDetectors(page, bugFindings, 'unauthed');
      return { context, page };
    });
    for (const ctx of createdContexts) {
      await ctx.close().catch(() => undefined);
    }
  },
});

export { expect };
