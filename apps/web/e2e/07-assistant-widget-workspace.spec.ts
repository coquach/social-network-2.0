import { apiRequest } from './helpers/api-client';
import { expect, test } from './helpers/fixtures';

test.describe('Domain 7: Assistant Widget, Assistant Workspace & AI Policy Gate', () => {
  test('AI Policy Gate dialog blocks Assistant composer until disclaimer is accepted (repeatable)', async ({
    page,
    e2eMeta,
  }) => {
    const policyCacheKey = `sentimeta:policy-acceptances:v1:${e2eMeta.userA.id}`;
    let aiAccepted = false;

    const appAcceptedOnly = {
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

    const allAccepted = {
      policies: [
        ...appAcceptedOnly.policies.slice(0, 2),
        {
          type: 'ai_chat_disclaimer',
          version: '1.0',
          acceptedAt: '2026-04-12T00:00:00.000Z',
        },
      ],
    };

    await page.route('**/api/v1/me/policy-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(aiAccepted ? allAccepted : appAcceptedOnly),
      });
    });

    await page.route('**/api/v1/me/policy-acceptances', async (route) => {
      aiAccepted = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(allAccepted),
      });
    });

    await page.addInitScript((key) => {
      window.localStorage.removeItem(key);
    }, policyCacheKey);

    await page.goto('/assistant', { waitUntil: 'domcontentloaded' });

    const aiDialog = page.getByRole('dialog');
    await expect(
      aiDialog.getByRole('heading', {
        name: 'Giới hạn trách nhiệm của Trợ lý AI',
        exact: true,
      })
    ).toBeVisible({ timeout: 15_000 });

    // Composer must stay hidden until AI disclaimer is accepted
    await expect(
      page.getByPlaceholder('Hỏi trợ lý Sentimeta AI...')
    ).toHaveCount(0);

    await aiDialog
      .getByRole('button', { name: 'Tôi đã đọc và đồng ý tiếp tục' })
      .click();

    await expect(aiDialog).toBeHidden({ timeout: 15_000 });
    await expect(
      page.getByPlaceholder('Hỏi trợ lý Sentimeta AI...')
    ).toBeVisible();
  });

  test('@smoke real Assistant SSE smoke & Assistant Thread create/list/delete in Assistant Workspace', async ({
    page,
    cleanup,
  }) => {
    test.setTimeout(90_000);

    await page.goto('/assistant', { waitUntil: 'domcontentloaded' });
    await cleanup.captureToken('userA', page);

    // Accept real AI disclaimer on BE once if User A hasn't accepted it yet
    const acceptAiBtn = page.getByRole('button', {
      name: 'Tôi đã đọc và đồng ý tiếp tục',
    });
    if (
      await acceptAiBtn
        .waitFor({ state: 'visible', timeout: 4_000 })
        .then(() => true)
        .catch(() => false)
    ) {
      await acceptAiBtn.click();
      await expect(acceptAiBtn).toBeHidden({ timeout: 15_000 });
    }

    const composer = page.getByPlaceholder('Hỏi trợ lý Sentimeta AI...');
    await expect(composer).toBeVisible({ timeout: 20_000 });

    // Start a clean Assistant Thread
    const newThreadBtn = page
      .getByRole('button', { name: 'Cuộc trò chuyện mới' })
      .first();
    if (await newThreadBtn.isVisible().catch(() => false)) {
      await newThreadBtn.click();
    }

    // Track created thread ID if POST /assistant/conversations/me fires
    let createdThreadId: string | null = null;
    const onResponse = async (res: import('@playwright/test').Response) => {
      if (
        res.request().method() === 'POST' &&
        res.url().includes('/assistant/conversations/me') &&
        res.ok()
      ) {
        const body = (await res.json().catch(() => null)) as {
          id?: string;
          _id?: string;
          conversationId?: string;
          data?: { id?: string; _id?: string };
        } | null;
        const id =
          body?.id || body?._id || body?.conversationId || body?.data?.id || body?.data?._id;
        if (id && !createdThreadId) {
          createdThreadId = id;
          cleanup.trackAssistantThread(id, 'userA');
        }
      }
    };
    page.on('response', onResponse);

    const prompt = 'Xin chào Sentimeta AI, hãy trả lời ngắn gọn đúng 1 câu.';
    await composer.fill(prompt);
    await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();

    // User message appears immediately
    await expect(
      page
        .locator('[data-testid="assistant-message-item"][data-role="user"]')
        .filter({ hasText: prompt })
    ).toBeVisible({ timeout: 15_000 });

    // Wait for real SSE response to finish streaming with non-empty assistant content
    const assistantMsg = page
      .locator('[data-testid="assistant-message-item"][data-role="assistant"]')
      .last();
    await expect(assistantMsg).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('assistant-responding')).toBeHidden({
      timeout: 45_000,
    });
    const replyContent = (await assistantMsg.innerText()).trim();
    expect(replyContent.length).toBeGreaterThan(2);

    // Also capture thread ID from URL query param (?thread=...) if not captured via POST
    const urlThreadId = new URL(page.url()).searchParams.get('thread');
    if (urlThreadId && urlThreadId !== createdThreadId) {
      createdThreadId = urlThreadId;
      cleanup.trackAssistantThread(urlThreadId, 'userA');
    }

    page.off('response', onResponse);

    // Delete the newly created Assistant Thread via UI
    const deleteCurrentBtn = page.getByRole('button', {
      name: 'Xóa cuộc trò chuyện hiện tại',
    });
    await expect(deleteCurrentBtn).toBeVisible({ timeout: 15_000 });
    await deleteCurrentBtn.click();

    const deleteDialog = page.getByRole('alertdialog');
    await expect(deleteDialog).toContainText('Xóa cuộc trò chuyện này?');
    await deleteDialog
      .getByRole('button', { name: 'Xóa cuộc trò chuyện' })
      .click();
    await expect(deleteDialog).toBeHidden({ timeout: 15_000 });
  });

  test('@smoke Assistant Widget opens on Home, toggles history drawer, and closes cleanly', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const openWidgetBtn = page.getByRole('button', {
      name: 'Mở Trợ lý Sentimeta AI',
    });
    await expect(openWidgetBtn).toBeVisible({ timeout: 20_000 });
    await openWidgetBtn.click();

    // Accept real AI disclaimer dialog if it pops up on first use
    const acceptAiBtn = page.getByRole('button', {
      name: 'Tôi đã đọc và đồng ý tiếp tục',
    });
    if (
      await acceptAiBtn
        .waitFor({ state: 'visible', timeout: 3_000 })
        .then(() => true)
        .catch(() => false)
    ) {
      await acceptAiBtn.click();
      await expect(acceptAiBtn).toBeHidden({ timeout: 15_000 });
    }

    const widgetDialog = page.getByRole('dialog', {
      name: 'Trợ lý Sentimeta AI',
    });
    await expect(widgetDialog).toBeVisible();
    await expect(
      widgetDialog.getByRole('heading', { name: 'Sentimeta AI' })
    ).toBeVisible();

    // Open and close Assistant Thread history drawer inside the widget
    await widgetDialog
      .getByRole('button', { name: 'Lịch sử trò chuyện' })
      .click();
    const historyDrawer = page.getByRole('dialog', {
      name: 'Lịch sử trò chuyện',
    });
    await expect(historyDrawer).toBeVisible();
    await historyDrawer.getByRole('button', { name: 'Đóng lịch sử' }).click();
    await expect(historyDrawer).toBeHidden();

    // Close widget
    await widgetDialog.getByRole('button', { name: 'Đóng cửa sổ' }).click();
    await expect(widgetDialog).toBeHidden();
  });

  test('edge cases: AI Policy Gate read-only history mode & multi-thread isolation with reload persistence', async ({
    page,
    e2eMeta,
    cleanup,
  }) => {
    test.setTimeout(120_000);

    // 1. Read-only history mode when AI disclaimer is unaccepted
    const policyCacheKey = `sentimeta:policy-acceptances:v1:${e2eMeta.userA.id}`;
    await page.route('**/api/v1/me/policy-status', async (route) => {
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

    await page.goto('/assistant', { waitUntil: 'domcontentloaded' });
    const aiDialog = page.getByRole('dialog');
    await expect(
      aiDialog.getByRole('heading', {
        name: 'Giới hạn trách nhiệm của Trợ lý AI',
        exact: true,
      })
    ).toBeVisible({ timeout: 15_000 });

    await aiDialog.getByRole('button', { name: 'Xem và xóa lịch sử' }).click();
    await expect(aiDialog).toBeHidden({ timeout: 10_000 });
    await expect(
      page.getByPlaceholder('Hỏi trợ lý Sentimeta AI...')
    ).toHaveCount(0);

    // Unroute policy mock so real Assistant Thread isolation test runs against BE
    await page.unroute('**/api/v1/me/policy-status');
    await page.goto('/assistant', { waitUntil: 'domcontentloaded' });
    await cleanup.captureToken('userA', page);

    const acceptAiBtn = page.getByRole('button', {
      name: 'Tôi đã đọc và đồng ý tiếp tục',
    });
    if (
      await acceptAiBtn
        .waitFor({ state: 'visible', timeout: 3_000 })
        .then(() => true)
        .catch(() => false)
    ) {
      await acceptAiBtn.click();
      await expect(acceptAiBtn).toBeHidden({ timeout: 15_000 });
    }

    const composer = page.getByPlaceholder('Hỏi trợ lý Sentimeta AI...');
    await expect(composer).toBeVisible({ timeout: 20_000 });

    const createdIds: string[] = [];
    const onResponse = async (res: import('@playwright/test').Response) => {
      if (
        res.request().method() === 'POST' &&
        res.url().includes('/assistant/conversations/me') &&
        res.ok()
      ) {
        const body = (await res.json().catch(() => null)) as {
          id?: string;
          _id?: string;
          conversationId?: string;
          data?: { id?: string; _id?: string };
        } | null;
        const id =
          body?.id ||
          body?._id ||
          body?.conversationId ||
          body?.data?.id ||
          body?.data?._id;
        if (id && !createdIds.includes(id)) {
          createdIds.push(id);
          cleanup.trackAssistantThread(id, 'userA');
        }
      }
    };
    page.on('response', onResponse);

    try {
      // 2. Create Thread 1
      await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
      const prompt1 = 'Chủ đề 1: Trả lời đúng 1 chữ "ALPHA".';
      await composer.fill(prompt1);
      await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();
      await expect(
        page
          .locator('[data-testid="assistant-message-item"][data-role="assistant"]')
          .last()
      ).toBeVisible({ timeout: 45_000 });
      await expect(page.getByTestId('assistant-responding')).toBeHidden({
        timeout: 45_000,
      });

      let thread1Id: string | null = null;
      await expect
        .poll(
          async () => {
            thread1Id =
              new URL(page.url()).searchParams.get('thread') ||
              createdIds[0] ||
              (await page
                .locator('[data-testid="assistant-thread-item"]')
                .first()
                .getAttribute('data-thread-id')
                .catch(() => null));
            return thread1Id;
          },
          { timeout: 15_000 }
        )
        .toBeTruthy();
      if (thread1Id && !createdIds.includes(thread1Id)) {
        createdIds.push(thread1Id);
        cleanup.trackAssistantThread(thread1Id, 'userA');
      }

      // 3. Create Thread 2
      await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
      const prompt2 = 'Chủ đề 2: Trả lời đúng 1 chữ "BETA".';
      await composer.fill(prompt2);
      await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();
      await expect(
        page
          .locator('[data-testid="assistant-message-item"][data-role="assistant"]')
          .last()
      ).toBeVisible({ timeout: 45_000 });
      await expect(page.getByTestId('assistant-responding')).toBeHidden({
        timeout: 45_000,
      });

      let thread2Id: string | null = null;
      await expect
        .poll(
          async () => {
            const urlThread = new URL(page.url()).searchParams.get('thread');
            const firstId = await page
              .locator('[data-testid="assistant-thread-item"]')
              .first()
              .getAttribute('data-thread-id')
              .catch(() => null);
            const candidate =
              (urlThread && urlThread !== thread1Id ? urlThread : null) ||
              createdIds.find((id) => id !== thread1Id) ||
              (firstId && firstId !== thread1Id ? firstId : null);
            thread2Id = candidate;
            return thread2Id;
          },
          { timeout: 15_000 }
        )
        .toBeTruthy();
      if (thread2Id && !createdIds.includes(thread2Id)) {
        createdIds.push(thread2Id);
        cleanup.trackAssistantThread(thread2Id, 'userA');
      }

      // 4. Switch back to Thread 1 and verify isolation (prompt1 visible, prompt2 NOT leaked)
      const thread1Item = page.locator(
        `[data-testid="assistant-thread-item"][data-thread-id="${thread1Id}"]`
      );
      await expect(thread1Item).toBeVisible({ timeout: 15_000 });
      await thread1Item.click();

      await expect(
        page
          .locator('[data-testid="assistant-message-item"][data-role="user"]')
          .filter({ hasText: prompt1 })
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        page
          .locator('[data-testid="assistant-message-item"][data-role="user"]')
          .filter({ hasText: prompt2 })
      ).toHaveCount(0);

      // 5. Reload with ?thread=thread1Id and verify history persists
      await page.goto(`/assistant?thread=${thread1Id}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(
        page
          .locator('[data-testid="assistant-message-item"][data-role="user"]')
          .filter({ hasText: prompt1 })
      ).toBeVisible({ timeout: 20_000 });
    } finally {
      page.off('response', onResponse);
    }
  });

  test('Assistant Widget -> Mở toàn màn hình preserves thread, Xem giới hạn trách nhiệm, Copy reply, and sidebar per-thread delete', async ({
    page,
    cleanup,
  }) => {
    test.setTimeout(90_000);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await cleanup.captureToken('userA', page);

    // Open Assistant Widget on Home
    const openBtn = page.getByRole('button', { name: 'Mở Trợ lý Sentimeta AI' });
    await expect(openBtn).toBeVisible({ timeout: 20_000 });
    await openBtn.click();
    const acceptAiBtn = page.getByRole('button', {
      name: 'Tôi đã đọc và đồng ý tiếp tục',
    });
    if (
      await acceptAiBtn
        .waitFor({ state: 'visible', timeout: 2_500 })
        .then(() => true)
        .catch(() => false)
    ) {
      await acceptAiBtn.click();
      await expect(acceptAiBtn).toBeHidden({ timeout: 15_000 });
    }

    const widgetDialog = page.getByRole('dialog', {
      name: 'Trợ lý Sentimeta AI',
    });
    await expect(widgetDialog).toBeVisible();

    // Start fresh thread in widget and send a short prompt
    const newBtn = widgetDialog.getByRole('button', {
      name: 'Cuộc trò chuyện mới',
    });
    if (await newBtn.isEnabled().catch(() => false)) {
      await newBtn.click();
    }

    const prompt = 'Hãy trả lời đúng 1 câu chào ngắn gọn.';
    await widgetDialog
      .getByPlaceholder('Hỏi trợ lý Sentimeta AI...')
      .fill(prompt);
    await widgetDialog.getByRole('button', { name: 'Gửi tin nhắn' }).click();

    await expect(
      widgetDialog
        .locator('[data-testid="assistant-message-item"][data-role="assistant"]')
        .last()
    ).toBeVisible({ timeout: 45_000 });
    await expect(widgetDialog.getByTestId('assistant-responding')).toBeHidden({
      timeout: 45_000,
    });

    // 1. Expand from Widget -> Assistant Workspace (Mở toàn màn hình)
    await widgetDialog.getByRole('button', { name: 'Mở toàn màn hình' }).click();
    await expect(page).toHaveURL(/\/assistant/, { timeout: 20_000 });

    const threadId = new URL(page.url()).searchParams.get('thread');
    if (threadId) {
      cleanup.trackAssistantThread(threadId, 'userA');
    }

    // Verify the conversation carried over into Assistant Workspace
    await expect(
      page
        .locator('[data-testid="assistant-message-item"][data-role="user"]')
        .filter({ hasText: prompt })
    ).toBeVisible({ timeout: 20_000 });

    // 2. Copy assistant reply -> button transitions to "Đã chép"
    const copyBtn = page.getByRole('button', { name: 'Sao chép' }).last();
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();
    await expect(
      page.getByRole('button', { name: 'Đã chép' }).last()
    ).toBeVisible({ timeout: 5_000 });

    // 3. Review AI disclaimer via "Xem giới hạn trách nhiệm" and close via "Quay lại"
    await page
      .getByRole('button', { name: 'Xem giới hạn trách nhiệm' })
      .click();
    const reviewDialog = page.getByRole('dialog');
    await expect(
      reviewDialog.getByRole('heading', {
        name: 'Giới hạn trách nhiệm của Trợ lý AI',
        exact: true,
      })
    ).toBeVisible();
    await reviewDialog.getByRole('button', { name: 'Quay lại' }).click();
    await expect(reviewDialog).toBeHidden();

    // 4. Delete thread from sidebar per-thread delete icon button
    if (threadId) {
      const threadRow = page.locator(
        `[data-testid="assistant-thread-item"][data-thread-id="${threadId}"]`
      );
      await expect(threadRow).toBeVisible({ timeout: 15_000 });
      await threadRow.hover();
      await threadRow.locator('button[aria-label^="Xóa "]').click();
      await expect(threadRow).toBeHidden({ timeout: 15_000 });
    }
  });

  test('Assistant RESTRICTED privacy badge, AssistantPolicyBanner, guided navigate action, and SSE error recovery', async ({
    page,
    bugFindings,
    cleanup,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const tokenA = await cleanup.captureToken('userA', page);

    // 1. Switch User A AI policy to RESTRICTED and guarantee restore to FULL
    const setRestricted = await apiRequest(tokenA, 'PATCH', '/users', {
      privacySettings: { aiPolicy: 'RESTRICTED' },
    });
    expect(setRestricted.ok).toBeTruthy();
    cleanup.add('restore aiPolicy to FULL', async () => {
      await apiRequest(tokenA, 'PATCH', '/users', {
        privacySettings: { aiPolicy: 'FULL' },
      });
    });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Mở Trợ lý Sentimeta AI' }).click();
    const widgetDialog = page.getByRole('dialog', {
      name: 'Trợ lý Sentimeta AI',
    });
    await expect(widgetDialog).toBeVisible();
    await expect(
      widgetDialog.getByText('Riêng tư', { exact: true })
    ).toBeVisible({ timeout: 15_000 });
    await widgetDialog.getByRole('button', { name: 'Đóng cửa sổ' }).click();

    // 2. Deterministic SSE test on /assistant: policyBlocked banner + navigate action, then 500 stream recovery
    let streamCall = 0;
    await page.route('**/api/v1/assistant/respond-stream', async (route) => {
      streamCall += 1;
      if (streamCall === 1) {
        const sseEvent = JSON.stringify({
          reply:
            'Chế độ Riêng tư tối đa đang bật nên tôi chưa thể đọc bài viết cá nhân của bạn.',
          conversationId: 'e2e-mock-thread-restricted',
          policyBlocked: true,
          sources: [],
          suggestedActions: [
            {
              type: 'navigate',
              label: 'Đi tới Quyền riêng tư',
              target: '/settings/privacy',
            },
          ],
        });
        await route.fulfill({
          status: 200,
          contentType: 'text/event-stream; charset=utf-8',
          body: `data: ${sseEvent}\n\n`,
        });
        return;
      }

      // Second call simulates a backend 500 stream failure
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Simulated SSE stream failure' }),
      });
    });

    await page.goto('/assistant', { waitUntil: 'domcontentloaded' });
    const composer = page.getByPlaceholder('Hỏi trợ lý Sentimeta AI...');
    await expect(composer).toBeVisible({ timeout: 20_000 });
    const newChatBtn = page
      .getByRole('button', { name: 'Cuộc trò chuyện mới' })
      .first();
    if (await newChatBtn.isVisible().catch(() => false)) {
      await newChatBtn.click();
    }

    await composer.fill('Tóm tắt bài viết gần nhất của tôi');
    await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();

    // AssistantPolicyBanner renders cleanly with the Restricted notice
    await expect(
      page.getByText('Chế độ Riêng tư tối đa đang bật', { exact: true })
    ).toBeVisible({ timeout: 15_000 });

    // Second send triggers simulated 500 -> isResponding MUST recover and composer remain usable
    await composer.fill('Thử lại khi stream lỗi');
    await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();
    await expect(page.getByTestId('assistant-responding')).toBeHidden({
      timeout: 15_000,
    });
    await expect(composer).toBeEnabled();

    // Clear the intentional simulated 500 from global bugFindings detector
    for (let i = bugFindings.length - 1; i >= 0; i--) {
      if (bugFindings[i].detail.includes('/assistant/respond-stream')) {
        bugFindings.splice(i, 1);
      }
    }
  });

  test('Assistant Cards (profile/group/post/music/emotion + URL safety) & ActionConfirmationCard (confirm, cancel, expired)', async ({
    page,
    e2eMeta,
  }) => {
    const futureExpiry = new Date(Date.now() + 10 * 60_000).toISOString();
    const pastExpiry = new Date(Date.now() - 10 * 60_000).toISOString();

    await page.route('**/api/v1/assistant/respond-stream', async (route) => {
      const sseEvent = JSON.stringify({
        reply: 'Dưới đây là các thẻ thông tin và đề xuất thao tác dành cho bạn.',
        conversationId: 'e2e-mock-cards-thread',
        sources: [],
        suggestedActions: [
          {
            id: 'card-profile-1',
            type: 'show_card',
            payload: {
              cardType: 'profile',
              title: e2eMeta.userB.fullName || 'Linh Phan',
              subtitle: 'Hồ sơ người dùng gợi ý',
              actionUrl: `/profile/${e2eMeta.userB.id}`,
              actionLabel: 'Xem hồ sơ',
            },
          },
          {
            id: 'card-group-1',
            type: 'show_card',
            payload: {
              cardType: 'group',
              title: 'Cộng đồng Sentimeta',
              subtitle: 'Nhóm chia sẻ cảm xúc',
              actionUrl: '/groups/explore',
            },
          },
          {
            id: 'card-post-unsafe',
            type: 'show_card',
            payload: {
              cardType: 'post',
              title: 'Bài viết có URL không an toàn',
              subtitle: 'Kiểm tra lọc XSS URL',
              actionUrl: 'javascript:alert(1)',
            },
          },
          {
            id: 'card-music-1',
            type: 'show_card',
            payload: {
              cardType: 'music',
              title: 'Nhạc thư giãn buổi tối',
              subtitle: 'Lo-fi Chill',
              actionUrl: 'https://example.com/chill.mp3',
            },
          },
          {
            id: 'card-emotion-1',
            type: 'show_card',
            payload: {
              cardType: 'emotion',
              title: 'Tổng quan cảm xúc tuần này',
              subtitle: 'Ổn định & tích cực',
              actionUrl: '/emotions',
            },
          },
          {
            id: 'prop-confirm-1',
            type: 'propose_action',
            payload: {
              actionName: 'mark_all_notifications_read',
              title: 'Đánh dấu tất cả thông báo đã đọc',
              description: 'Đánh dấu toàn bộ thông báo chưa đọc của bạn.',
              params: {},
              idempotencyKey: 'e2e-idem-confirm-1',
              proposalToken: 'e2e-proposal-token-confirm-1',
              expiresAt: futureExpiry,
              confirmLabel: 'Xác nhận đọc tất cả',
              cancelLabel: 'Bỏ qua',
            },
          },
          {
            id: 'prop-cancel-1',
            type: 'propose_action',
            payload: {
              actionName: 'send_friend_request',
              title: 'Gửi lời mời kết bạn',
              description: 'Gửi lời mời kết bạn đến người dùng gợi ý.',
              params: { targetUserId: e2eMeta.userB.id },
              idempotencyKey: 'e2e-idem-cancel-1',
              proposalToken: 'e2e-proposal-token-cancel-1',
              expiresAt: futureExpiry,
              confirmLabel: 'Gửi lời mời',
              cancelLabel: 'Hủy đề xuất',
            },
          },
          {
            id: 'prop-expired-1',
            type: 'propose_action',
            payload: {
              actionName: 'join_group',
              title: 'Tham gia nhóm hết hạn',
              description: 'Đề xuất này đã hết hạn.',
              params: { groupId: 'expired-group' },
              idempotencyKey: 'e2e-idem-expired-1',
              proposalToken: 'e2e-proposal-token-expired-1',
              expiresAt: pastExpiry,
            },
          },
        ],
      });

      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream; charset=utf-8',
        body: `data: ${sseEvent}\n\n`,
      });
    });

    await page.route('**/api/v1/assistant/actions/execute', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          actionName: 'mark_all_notifications_read',
          message: 'Đã đánh dấu tất cả thông báo đã đọc.',
        }),
      });
    });

    await page.goto('/assistant', { waitUntil: 'domcontentloaded' });
    const composer = page.getByPlaceholder('Hỏi trợ lý Sentimeta AI...');
    await expect(composer).toBeVisible({ timeout: 20_000 });

    await composer.fill('Gợi ý thẻ thông tin và thao tác nhanh giúp tôi');
    await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();

    // 1. Verify all 5 AssistantCard types render in the cards region
    const cardsRegion = page
      .getByRole('region', { name: 'Thẻ thông tin đính kèm' })
      .last();
    await expect(cardsRegion).toBeVisible({ timeout: 15_000 });
    await expect(
      cardsRegion.getByText(e2eMeta.userB.fullName || 'Linh Phan')
    ).toBeVisible();
    await expect(cardsRegion.getByText('Cộng đồng Sentimeta')).toBeVisible();
    await expect(
      cardsRegion.getByText('Bài viết có URL không an toàn')
    ).toBeVisible();
    await expect(cardsRegion.getByText('Nhạc thư giãn buổi tối')).toBeVisible();
    await expect(
      cardsRegion.getByText('Tổng quan cảm xúc tuần này')
    ).toBeVisible();

    // 2. Verify ActionConfirmationCard: Confirm executes, Cancel transitions to cancelled, Expired is blocked
    await page
      .getByRole('button', { name: 'Xác nhận đọc tất cả', exact: true })
      .click();
    await expect(
      page
        .getByTestId('assistant-message-list')
        .getByText('Đã đánh dấu tất cả thông báo đã đọc.')
    ).toBeVisible({ timeout: 10_000 });

    await page
      .getByRole('button', { name: 'Hủy đề xuất', exact: true })
      .click();
    await expect(page.getByText('Đã hủy thao tác')).toBeVisible({
      timeout: 10_000,
    });

    await expect(page.getByText('Tham gia nhóm hết hạn')).toBeVisible();
    await expect(page.getByText(/hết hạn/i).first()).toBeVisible();

    // 3. Unsafe XSS card must NOT render a navigate button; safe profile card navigates cleanly
    const unsafeCardRow = cardsRegion
      .locator('> div')
      .filter({ hasText: 'Bài viết có URL không an toàn' });
    await expect(unsafeCardRow.getByRole('button')).toHaveCount(0);

    await cardsRegion.getByRole('button', { name: 'Xem hồ sơ' }).click();
    await expect(page).toHaveURL(new RegExp(`/profile/${e2eMeta.userB.id}`), {
      timeout: 15_000,
    });
  });

  test('AssistantCards inline_tier_a action (error -> retry -> success) & music Play/Pause toggle', async ({
    page,
    bugFindings,
  }) => {
    let joinAttempt = 0;

    await page.route('**/api/v1/assistant/respond-stream', async (route) => {
      const sseEvent = JSON.stringify({
        reply: 'Bạn có thể tham gia nhóm hoặc nghe thử nhạc trực tiếp ngay trên thẻ.',
        conversationId: 'e2e-mock-inline-tier-a',
        sources: [],
        suggestedActions: [
          {
            id: 'card-inline-join',
            type: 'show_card',
            payload: {
              cardType: 'group',
              title: 'Nhóm Thiền & Cân Bằng',
              subtitle: 'Thao tác inline tier A',
              actionUrl: '/groups/e2e-inline-group-1',
              metadata: {
                interactionMode: 'inline_tier_a',
                inlineAction: 'join_group',
                entityId: 'e2e-inline-group-1',
              },
            },
          },
          {
            id: 'card-music-play',
            type: 'show_card',
            payload: {
              cardType: 'music',
              title: 'Rainy Night Piano',
              subtitle: 'Ambient',
              actionUrl: 'https://example.com/rainy-piano.mp3',
            },
          },
        ],
      });

      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream; charset=utf-8',
        body: `data: ${sseEvent}\n\n`,
      });
    });

    await page.route(
      '**/api/v1/groups/e2e-inline-group-1/join-requests',
      async (route) => {
        joinAttempt += 1;
        if (joinAttempt === 1) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ message: 'Simulated transient error' }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, response: 'Joined' }),
        });
      }
    );

    await page.goto('/assistant', { waitUntil: 'domcontentloaded' });
    const composer = page.getByPlaceholder('Hỏi trợ lý Sentimeta AI...');
    await expect(composer).toBeVisible({ timeout: 20_000 });
    await page.waitForLoadState('networkidle').catch(() => undefined);

    await composer.fill('Gợi ý nhóm và nhạc có thể thao tác trực tiếp');
    await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();

    const cardsRegion = page
      .getByRole('region', { name: 'Thẻ thông tin đính kèm' })
      .last();
    await expect(cardsRegion).toBeVisible({ timeout: 15_000 });

    // 1. Inline Tier A action: first click hits simulated 500 -> shows "Thử lại" -> second click succeeds
    const groupCard = cardsRegion
      .locator('> div')
      .filter({ hasText: 'Nhóm Thiền & Cân Bằng' });
    await groupCard.getByRole('button').last().click();

    const retryBtn = groupCard.getByRole('button', { name: 'Thử lại' });
    await expect(retryBtn).toBeVisible({ timeout: 10_000 });
    await retryBtn.click();

    await expect(retryBtn).toBeHidden({ timeout: 10_000 });
    await expect(groupCard).toContainText(/Đã|Tham gia|gửi/i);

    // 2. Music card Play button is interactive without throwing runtime pageerror
    const playBtn = cardsRegion.getByRole('button', { name: 'Nghe thử' });
    await expect(playBtn).toBeVisible();
    await playBtn.click();

    // Clear intentional simulated 500 from global bugFindings detector
    for (let i = bugFindings.length - 1; i >= 0; i--) {
      if (bugFindings[i].detail.includes('/groups/e2e-inline-group-1/join-requests')) {
        bugFindings.splice(i, 1);
      }
    }
  });
});
