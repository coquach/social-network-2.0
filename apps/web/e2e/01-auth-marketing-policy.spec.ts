import { expect, test } from './helpers/fixtures';

test.describe('Domain 1: Auth, Marketing & Policy Gate', () => {
  test('@smoke unauthenticated visitor is redirected to /marketing with Clerk sign-in', async ({
    openUnauthedPage,
  }) => {
    const { page } = await openUnauthedPage();

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/marketing/);
    await expect(
      page.getByRole('heading', { name: /More than just friends truly connect/i })
    ).toBeVisible();
    await expect(
      page.getByText(/connect with global community on Sentimeta/i)
    ).toBeVisible();

    // Unauthenticated visitor on /sign-in renders Clerk sign-in surface
    await page.goto('/sign-in', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.locator('.cl-rootBox, [data-clerk-component]').first()).toBeVisible({
      timeout: 20_000,
    });
  });

  test('@smoke authenticated regular user redirects away from /marketing, /sign-in, and /admin', async ({
    page,
  }) => {
    await page.goto('/marketing', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText('Theo dõi điều mới nhất')).toBeVisible();

    await page.goto('/sign-in', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/$/);

    // Non-staff seeded user must be blocked from Admin Dashboard
    await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page).not.toHaveURL(/\/admin/);
    await expect(page).toHaveURL(/\/$/);
  });

  test('Policy Gate blocks app until Terms & Privacy are accepted (repeatable via route interception)', async ({
    page,
    e2eMeta,
  }) => {
    const policyCacheKey = `sentimeta:policy-acceptances:v1:${e2eMeta.userA.id}`;
    let accepted = false;

    const unacceptedPayload = {
      policies: [
        { type: 'terms_of_service', version: '1.0', acceptedAt: null },
        { type: 'privacy_policy', version: '1.0', acceptedAt: null },
        { type: 'ai_chat_disclaimer', version: '1.0', acceptedAt: null },
      ],
    };

    const acceptedPayload = {
      policies: [
        {
          type: 'terms_of_service',
          version: '1.0',
          acceptedAt: '2026-04-12T00:00:00.000Z',
        },
        {
          type: 'privacy_policy',
          version: '1.0',
          acceptedAt: '2026-04-12T00:00:00.000Z',
        },
        { type: 'ai_chat_disclaimer', version: '1.0', acceptedAt: null },
      ],
    };

    await page.route('**/api/v1/me/policy-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(accepted ? acceptedPayload : unacceptedPayload),
      });
    });

    await page.route('**/api/v1/me/policy-acceptances', async (route) => {
      accepted = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(acceptedPayload),
      });
    });

    await page.addInitScript((key) => {
      window.localStorage.removeItem(key);
    }, policyCacheKey);

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const gate = page.getByTestId('policy-gate');
    await expect(gate).toBeVisible();
    await expect(
      gate.getByRole('heading', { name: 'Điều khoản và quyền riêng tư' })
    ).toBeVisible();

    const submitBtn = gate.getByRole('button', { name: 'Đồng ý và tiếp tục' });
    await expect(submitBtn).toBeDisabled();

    await gate.getByRole('checkbox', { name: /Điều khoản sử dụng/i }).click();
    await expect(submitBtn).toBeDisabled();

    await gate
      .getByRole('checkbox', { name: /Chính sách quyền riêng tư/i })
      .click();
    await expect(submitBtn).toBeEnabled();

    await submitBtn.click();
    await expect(gate).toBeHidden();
    await expect(page.getByText('Theo dõi điều mới nhất')).toBeVisible();
  });

  test('Policy Gate handles 409 POLICY_VERSION_CHANGED and recovers on re-acceptance', async ({
    page,
    e2eMeta,
  }) => {
    const policyCacheKey = `sentimeta:policy-acceptances:v1:${e2eMeta.userA.id}`;
    let attempt = 0;

    await page.route('**/api/v1/me/policy-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          policies: [
            { type: 'terms_of_service', version: '1.0', acceptedAt: null },
            { type: 'privacy_policy', version: '1.0', acceptedAt: null },
            { type: 'ai_chat_disclaimer', version: '1.0', acceptedAt: null },
          ],
        }),
      });
    });

    await page.route('**/api/v1/me/policy-acceptances', async (route) => {
      attempt += 1;
      if (attempt === 1) {
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'POLICY_VERSION_CHANGED',
            message: 'Policy version changed',
            requiredPolicies: [
              { type: 'terms_of_service', version: '1.0', acceptedAt: null },
              { type: 'privacy_policy', version: '1.0', acceptedAt: null },
            ],
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          policies: [
            {
              type: 'terms_of_service',
              version: '1.0',
              acceptedAt: '2026-04-12T00:00:00.000Z',
            },
            {
              type: 'privacy_policy',
              version: '1.0',
              acceptedAt: '2026-04-12T00:00:00.000Z',
            },
            { type: 'ai_chat_disclaimer', version: '1.0', acceptedAt: null },
          ],
        }),
      });
    });

    await page.addInitScript((key) => {
      window.localStorage.removeItem(key);
    }, policyCacheKey);

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const gate = page.getByTestId('policy-gate');
    await expect(gate).toBeVisible();

    await gate.getByRole('checkbox', { name: /Điều khoản sử dụng/i }).click();
    await gate
      .getByRole('checkbox', { name: /Chính sách quyền riêng tư/i })
      .click();
    await gate.getByRole('button', { name: 'Đồng ý và tiếp tục' }).click();

    // 409 should surface an alert inside the gate and keep blocking
    await expect(gate.getByRole('alert')).toBeVisible();

    // Re-check checkboxes after revision bump (if reset) and submit again
    const checkboxes = gate.getByRole('checkbox');
    const cbCount = await checkboxes.count();
    for (let i = 0; i < cbCount; i++) {
      const cb = checkboxes.nth(i);
      const checked =
        (await cb.getAttribute('data-state')) === 'checked' ||
        (await cb.isChecked().catch(() => false));
      if (!checked) {
        await cb.click();
      }
    }

    await gate.getByRole('button', { name: 'Đồng ý và tiếp tục' }).click();
    await expect(gate).toBeHidden();
    await expect(page.getByText('Theo dõi điều mới nhất')).toBeVisible();
  });

  test('unauthenticated deep-links to protected routes all redirect to /marketing without crashing', async ({
    openUnauthedPage,
  }) => {
    const { page } = await openUnauthedPage();
    const protectedRoutes = [
      '/conversations',
      '/settings/privacy',
      '/assistant',
      '/emotions',
      '/groups/my-groups',
      '/admin/users',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/marketing/, { timeout: 15_000 });
    }
  });
});
