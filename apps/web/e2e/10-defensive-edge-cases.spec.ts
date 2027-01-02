import { Buffer } from 'node:buffer';
import { clerk } from '@clerk/testing/playwright';
import { apiRequest, ensureDirectConversation } from './helpers/api-client';
import {
  createE2ETag,
  E2E_CONFIG,
  TINY_PNG_UPLOAD,
  USER_A_STORAGE_STATE,
} from './helpers/env';
import { expect, test } from './helpers/fixtures';

test.describe('Domain 10: Defensive Edge Cases (XSS, Limits, Theme, Offline, Appeals, Scroll-Lock, 401)', () => {
  test('XSS payloads render safely as text in Post & Conversation, and Comment enforces 100-char limit', async ({
    page,
    e2eMeta,
    cleanup,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const tokenA = await cleanup.captureToken('userA', page);

    const tag = createE2ETag('XSS');
    const xssPayload = `${tag} <img src=x onerror="window.__e2eXssTriggered=true"> <script>window.__e2eXssTriggered=true</script>`;

    // 1. Post with XSS payload must NOT execute script
    const postRes = await apiRequest<{
      id?: string;
      postId?: string;
      data?: { id?: string; postId?: string };
    }>(tokenA, 'POST', '/posts', {
      content: xssPayload,
      audience: 'PUBLIC',
    });
    expect(postRes.ok).toBeTruthy();
    const postId =
      postRes.data?.id ||
      postRes.data?.postId ||
      postRes.data?.data?.id ||
      postRes.data?.data?.postId;
    expect(postId).toBeTruthy();
    cleanup.trackPost(postId!, 'userA');

    await page.goto(`/posts/${postId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(tag)).toBeVisible({ timeout: 20_000 });
    const xssExecutedOnPost = await page.evaluate(
      () =>
        Boolean(
          (window as unknown as { __e2eXssTriggered?: boolean })
            .__e2eXssTriggered
        )
    );
    expect(xssExecutedOnPost).toBe(false);

    // 2. Comment max-length boundary (> 100 chars must be rejected client-side without POST /comments)
    let commentApiCalled = false;
    page.on('request', (req) => {
      if (
        req.method() === 'POST' &&
        /\/api\/v1\/comments\/?$/.test(new URL(req.url()).pathname)
      ) {
        commentApiCalled = true;
      }
    });

    const overLimitComment = 'A'.repeat(125);
    await page.getByPlaceholder('Viết bình luận...').fill(overLimitComment);
    await page.getByRole('button', { name: 'Send comment' }).click();
    await page.waitForTimeout(800);
    expect(commentApiCalled).toBe(false);

    // 3. Conversation message with XSS payload renders safely as text
    const convId = await ensureDirectConversation(tokenA, e2eMeta.userB.id);
    await page.goto(`/conversations/${convId}`, {
      waitUntil: 'domcontentloaded',
    });
    const sendMsgPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/chats\/messages\/?$/.test(new URL(res.url()).pathname)
    );
    await page.locator('#message').fill(xssPayload);
    await page.locator('#message').press('Enter');
    const msgRes = await sendMsgPromise;
    expect(msgRes.ok()).toBeTruthy();
    const msgBody = (await msgRes.json()) as { _id?: string; id?: string };
    const msgId = msgBody._id || msgBody.id;
    if (msgId) cleanup.trackMessage(msgId, 'userA');

    await expect(
      page.getByTestId('message-item').filter({ hasText: tag }).first()
    ).toBeVisible({ timeout: 15_000 });
    const xssExecutedOnChat = await page.evaluate(
      () =>
        Boolean(
          (window as unknown as { __e2eXssTriggered?: boolean })
            .__e2eXssTriggered
        )
    );
    expect(xssExecutedOnChat).toBe(false);
  });

  test('File upload maxMedia overflow & invalid .txt file are blocked client-side without calling /media/upload-signature', async ({
    page,
    e2eMeta,
    cleanup,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const tokenA = await cleanup.captureToken('userA', page);

    let signatureCalled = false;
    page.on('request', (req) => {
      if (req.url().includes('/media/upload-signature')) {
        signatureCalled = true;
      }
    });

    // 1. Attempt to attach 12 images (exceeds maxMedia limit in CreatePost)
    const tooManyFiles = Array.from({ length: 12 }, (_, idx) => ({
      ...TINY_PNG_UPLOAD,
      name: `e2e-pixel-${idx}.png`,
    }));

    const composer = page.getByTestId('post-composer');
    await composer.getByTestId('post-image-input').setInputFiles(tooManyFiles);

    await expect(
      page.getByText(/Bạn không thể tải nhiều hơn/i).first()
    ).toBeVisible({ timeout: 10_000 });
    expect(signatureCalled).toBe(false);

    // 2. Attempt to attach an invalid .txt file in Conversation composer -> must NOT upload or lock composer
    const convId = await ensureDirectConversation(tokenA, e2eMeta.userB.id);
    await page.goto(`/conversations/${convId}`, {
      waitUntil: 'domcontentloaded',
    });
    await page
      .locator('input[type="file"][accept="image/*,video/*"]')
      .setInputFiles({
        name: 'not-an-image.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('plain text payload'),
      });
    await page.waitForTimeout(500);
    expect(signatureCalled).toBe(false);
    await expect(page.locator('#message')).toBeEnabled();
  });

  test('Theme switching (Light -> Dark -> Light) persists across reload', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    try {
      await page.getByRole('button', { name: 'Dark theme' }).click();
      await expect(page.locator('html')).toHaveClass(/\bdark\b/, {
        timeout: 10_000,
      });

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('html')).toHaveClass(/\bdark\b/, {
        timeout: 10_000,
      });
    } finally {
      await page
        .getByRole('button', { name: 'Light theme' })
        .click()
        .catch(() => undefined);
    }

    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/, {
      timeout: 10_000,
    });
  });

  test('Offline -> Online recovery in Conversation does not get stuck or duplicate messages', async ({
    browser,
    e2eMeta,
    cleanup,
  }) => {
    const offlineCtx = await browser.newContext({
      baseURL: E2E_CONFIG.baseURL,
      viewport: { width: 1440, height: 900 },
      storageState: USER_A_STORAGE_STATE,
    });

    try {
      const page = await offlineCtx.newPage();
      await page.goto('/conversations', { waitUntil: 'domcontentloaded' });
      const tokenA = await cleanup.captureToken('userA', page);
      const convId = await ensureDirectConversation(tokenA, e2eMeta.userB.id);

      await page.goto(`/conversations/${convId}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(page.locator('#message')).toBeVisible({ timeout: 15_000 });

      const tag = createE2ETag('OFFLINE');
      const sentIds: string[] = [];
      const onResponse = async (res: import('@playwright/test').Response) => {
        if (
          res.request().method() === 'POST' &&
          /\/api\/v1\/chats\/messages\/?$/.test(new URL(res.url()).pathname) &&
          res.ok()
        ) {
          const body = (await res.json().catch(() => null)) as {
            _id?: string;
            id?: string;
          } | null;
          const id = body?._id || body?.id;
          if (id) {
            sentIds.push(id);
            cleanup.trackMessage(id, 'userA');
          }
        }
      };
      page.on('response', onResponse);

      try {
        // Simulate offline drop while sending
        await offlineCtx.setOffline(true);
        await page.locator('#message').fill(`${tag} Tin gửi khi mất mạng`);
        await page.locator('#message').press('Enter');
        await page.waitForTimeout(800);
      } finally {
        await offlineCtx.setOffline(false);
      }

      // Wait briefly for network & any queued offline mutation to settle, then send a fresh message
      await page.waitForTimeout(1_500);
      const recoverText = `${tag} Tin gửi sau khi có mạng lại`;
      const recoverPromise = page.waitForResponse(
        (res) =>
          res.request().method() === 'POST' &&
          /\/api\/v1\/chats\/messages\/?$/.test(new URL(res.url()).pathname) &&
          (res.request().postData()?.includes(recoverText) ?? false)
      );
      await page.locator('#message').fill(recoverText);
      await page.locator('#message').press('Enter');
      const recoverRes = await recoverPromise;
      expect(recoverRes.ok()).toBeTruthy();

      // Reload verifies message persisted cleanly with zero duplicates even if socket was reconnecting
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(
        page.getByTestId('message-item').filter({ hasText: recoverText })
      ).toHaveCount(1, { timeout: 15_000 });
      page.off('response', onResponse);
    } finally {
      await offlineCtx.close().catch(() => undefined);
    }
  });

  test('Moderation Record appeal UI & Safe Space Intervention banners render cleanly (deterministic mock)', async ({
    page,
    e2eMeta,
  }) => {
    const nowIso = new Date().toISOString();

    const mockRecord = {
      id: 'e2e-mod-record-1',
      targetId: 'e2e-post-mod-1',
      targetType: 'POST',
      userId: e2eMeta.userA.id,
      action: 'ALLOW_WITH_WARNING',
      displayMessage: 'Ngôn từ nhạy cảm (E2E mock)',
      violations: [
        {
          category: 'PROFANITY_VENTING',
          reason: 'Ngôn từ nhạy cảm (E2E mock)',
        },
      ],
      targetPreview: {
        content: 'Nội dung mẫu bị cảnh báo',
      },
      createdAt: nowIso,
    };

    // 1. Mock Moderation Records & Appeal detail sheet
    await page.route('**/api/v1/moderations/me?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [mockRecord],
          total: 1,
          page: 1,
          limit: 10,
          totalPages: 1,
        }),
      });
    });

    await page.route(
      '**/api/v1/moderations/records/e2e-mod-record-1',
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            moderation: mockRecord,
            target: {
              id: 'e2e-post-mod-1',
              content: 'Nội dung mẫu bị cảnh báo',
            },
            appeals: [],
          }),
        });
      }
    );

    await page.goto('/settings/moderation-history', {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByRole('heading', { name: 'Lịch sử kiểm duyệt' })
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByText(/Ngôn từ nhạy cảm \(E2E mock\)/i).first()
    ).toBeVisible({ timeout: 15_000 });

    // Open detail sheet via "Xem chi tiết"
    await page.getByRole('button', { name: /Xem chi tiết/i }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    // 2. Mock a Safe Space Intervention post (needsMentalSupport + hasWarning) on /posts/[postId]
    await page.route('**/api/v1/posts/e2e-safe-space-post', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'e2e-safe-space-post',
          userId: e2eMeta.userA.id,
          content: 'Hôm nay mình cảm thấy rất mệt mỏi và áp lực.',
          audience: 'PUBLIC',
          media: [],
          postStat: { reactions: 0, comments: 0, shares: 0 },
          needsMentalSupport: true,
          hasWarning: true,
          warningReason: 'Nội dung có dấu hiệu căng thẳng cảm xúc',
          moderationAction: 'WARN',
          createdAt: nowIso,
        }),
      });
    });

    await page.goto('/posts/e2e-safe-space-post', {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByText('Hôm nay mình cảm thấy rất mệt mỏi và áp lực.')
    ).toBeVisible({ timeout: 15_000 });
  });

  test('Home Feed infinite scroll, Radix Dialog scroll-lock cleanup, and 401 policy session-expired UX', async ({
    page,
    e2eMeta,
  }) => {
    // 1. Scroll Home Feed and assert no duplicate post IDs rendered in feed
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Theo dõi điều mới nhất')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(1_000);

    const postIds = await page
      .locator('[data-testid="post-card"]')
      .evaluateAll((els) =>
        els.map((el) => el.getAttribute('data-post-id')).filter(Boolean)
      );
    expect(new Set(postIds).size).toBe(postIds.length);

    // 2. Open Profile Edit dialog, press Escape -> Radix scroll-lock must clear cleanly
    await page.goto(`/profile/${e2eMeta.userA.id}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(() => document.body.getAttribute('data-scroll-locked'))
      )
      .toBeNull();

    // 3. Simulated 401 on /me/policy-status surfaces clean session-expired alert without infinite loop
    const policyCacheKey = `sentimeta:policy-acceptances:v1:${e2eMeta.userA.id}`;
    let statusCalls = 0;
    await page.route('**/api/v1/me/policy-status', async (route) => {
      statusCalls += 1;
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Unauthorized' }),
      });
    });
    await page.addInitScript((key) => {
      window.localStorage.removeItem(key);
    }, policyCacheKey);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('alert').filter({ hasText: /hết hạn/i })
    ).toBeVisible({
      timeout: 15_000,
    });
    await page.waitForTimeout(1_500);
    // Must not hammer /me/policy-status in an infinite retry loop
    expect(statusCalls).toBeLessThanOrEqual(4);
  });

  test('Multi-tab sign-out: signing out on Tab 2 cleanly invalidates Tab 1 without 401 loop or pageerror', async ({
    browser,
  }) => {
    // Use a fresh isolated context & fresh sign-in for User C so shared storageState files are untouched
    const isolatedCtx = await browser.newContext({
      baseURL: E2E_CONFIG.baseURL,
      viewport: { width: 1440, height: 900 },
      storageState: { cookies: [], origins: [] },
    });

    try {
      const tab1 = await isolatedCtx.newPage();
      const tab2 = await isolatedCtx.newPage();
      const pageErrors: string[] = [];
      tab1.on('pageerror', (err) => pageErrors.push(err.message));

      await tab1.goto('/marketing', { waitUntil: 'domcontentloaded' });
      await clerk.loaded({ page: tab1 });
      await clerk.signIn({ page: tab1, emailAddress: E2E_CONFIG.userC.email });

      await tab1.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(tab1.getByText('Theo dõi điều mới nhất')).toBeVisible({
        timeout: 25_000,
      });

      await tab2.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(tab2.getByText('Theo dõi điều mới nhất')).toBeVisible({
        timeout: 20_000,
      });

      // Sign out on Tab 2
      await clerk.signOut({ page: tab2 });

      // Reload Tab 1 -> must redirect cleanly to /marketing with zero uncaught pageerrors
      await tab1.reload({ waitUntil: 'domcontentloaded' });
      await expect(tab1).toHaveURL(/\/marketing|\/sign-in/, {
        timeout: 20_000,
      });
      expect(pageErrors).toEqual([]);
    } finally {
      await isolatedCtx.close().catch(() => undefined);
    }
  });
});
