import fs from 'node:fs';
import { clerk, clerkSetup } from '@clerk/testing/playwright';
import { expect, test as setup, type Browser } from '@playwright/test';
import {
  acceptPolicyGateIfVisible,
  apiRequest,
  getClerkTokenFromPage,
} from './helpers/api-client';
import {
  ADMIN_STORAGE_STATE,
  AUTH_DIR,
  E2E_CONFIG,
  USER_A_STORAGE_STATE,
  USER_B_STORAGE_STATE,
  USER_C_STORAGE_STATE,
  writeSessionMeta,
  type E2EAccountConfig,
  type E2EUserMeta,
} from './helpers/env';

async function signInAndSaveState(
  browser: Browser,
  account: E2EAccountConfig,
  storagePath: string,
  expectedLanding: 'user' | 'admin'
): Promise<E2EUserMeta> {
  const context = await browser.newContext({
    baseURL: E2E_CONFIG.baseURL,
    viewport: { width: 1440, height: 900 },
    permissions: ['camera', 'microphone'],
  });

  try {
    const page = await context.newPage();

    // Navigate to an unprotected route that loads Clerk before signing in
    await page.goto('/marketing', { waitUntil: 'domcontentloaded' });
    await clerk.loaded({ page });

    // Ticket-based email sign-in via CLERK_SECRET_KEY avoids CAPTCHA/bot challenges;
    // falls back to password sign-in if email ticket is unavailable.
    try {
      await clerk.signIn({
        page,
        emailAddress: account.email,
      });
    } catch {
      await clerk.signIn({
        page,
        signInParams: {
          strategy: 'password',
          identifier: account.email,
          password: account.password,
        },
      });
    }

    if (expectedLanding === 'admin') {
      await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/admin\/dashboard/, { timeout: 25_000 });
    } else {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle').catch(() => undefined);

      // Automatically accept app Policy Gate once if the seeded account hasn't yet
      await acceptPolicyGateIfVisible(page);

      // Wait until authenticated feed shell is ready (not redirected to /marketing)
      await expect(page).not.toHaveURL(/\/marketing|\/sign-in/, {
        timeout: 25_000,
      });
      await expect(page.getByText('Theo dõi điều mới nhất')).toBeVisible({
        timeout: 25_000,
      });
    }

    const clerkInfo = await page.evaluate(() => {
      const c = (
        window as unknown as {
          Clerk?: {
            user?: {
              id: string;
              firstName?: string | null;
              lastName?: string | null;
              fullName?: string | null;
              primaryEmailAddress?: { emailAddress?: string } | null;
            };
          };
        }
      ).Clerk;
      return {
        id: c?.user?.id || '',
        firstName: c?.user?.firstName || '',
        lastName: c?.user?.lastName || '',
        fullName: c?.user?.fullName || '',
        email: c?.user?.primaryEmailAddress?.emailAddress || '',
      };
    });

    if (!clerkInfo.id) {
      throw new Error(`Signed in as ${account.email} but window.Clerk.user.id is empty.`);
    }

    // Also resolve profile name from backend User service so searches/cards match BE display names
    let firstName = clerkInfo.firstName;
    let lastName = clerkInfo.lastName;
    try {
      const token = await getClerkTokenFromPage(page);
      const userRes = await apiRequest<{
        firstName?: string;
        lastName?: string;
      }>(token, 'GET', `/users/${clerkInfo.id}`);
      if (userRes.ok && userRes.data) {
        firstName = userRes.data.firstName || firstName;
        lastName = userRes.data.lastName || lastName;
      }
    } catch {
      // Fall back to Clerk profile names
    }

    const fullName =
      `${firstName} ${lastName}`.trim() || clerkInfo.fullName || account.email;

    fs.mkdirSync(AUTH_DIR, { recursive: true });
    await context.storageState({ path: storagePath });

    return {
      id: clerkInfo.id,
      email: clerkInfo.email || account.email,
      firstName,
      lastName,
      fullName,
    };
  } finally {
    await context.close();
  }
}

setup('authenticate seeded E2E accounts (User A, User B, optional Admin)', async ({ browser }) => {
  await clerkSetup();

  const userA = await signInAndSaveState(
    browser,
    E2E_CONFIG.userA,
    USER_A_STORAGE_STATE,
    'user'
  );

  const userB = await signInAndSaveState(
    browser,
    E2E_CONFIG.userB,
    USER_B_STORAGE_STATE,
    'user'
  );

  const userC = await signInAndSaveState(
    browser,
    E2E_CONFIG.userC,
    USER_C_STORAGE_STATE,
    'user'
  );

  let admin: E2EUserMeta | null = null;
  if (E2E_CONFIG.admin) {
    admin = await signInAndSaveState(
      browser,
      E2E_CONFIG.admin,
      ADMIN_STORAGE_STATE,
      'admin'
    );
  } else if (fs.existsSync(ADMIN_STORAGE_STATE)) {
    fs.unlinkSync(ADMIN_STORAGE_STATE);
  }

  writeSessionMeta({ userA, userB, userC, admin });
});
