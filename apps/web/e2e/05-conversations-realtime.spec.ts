import { apiRequest, ensureDirectConversation } from './helpers/api-client';
import { createE2ETag, TINY_PNG_UPLOAD } from './helpers/env';
import { expect, test } from './helpers/fixtures';

test.describe('Domain 5: Conversations Realtime', () => {
  test('@smoke 2-browser realtime text messaging (no duplicate), presence, reply, and delete', async ({
    page,
    e2eMeta,
    cleanup,
    openUserBPage,
  }) => {
    await page.goto('/conversations', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', {
        name: 'Chọn cuộc trò chuyện để bắt đầu nhắn tin',
      })
    ).toBeVisible();

    const tokenA = await cleanup.captureToken('userA', page);
    const conversationId = await ensureDirectConversation(
      tokenA,
      e2eMeta.userB.id
    );

    // Open the same Conversation in both User A and User B browsers
    const { page: pageB } = await openUserBPage();
    await Promise.all([
      page.goto(`/conversations/${conversationId}`, {
        waitUntil: 'domcontentloaded',
      }),
      pageB.goto(`/conversations/${conversationId}`, {
        waitUntil: 'domcontentloaded',
      }),
    ]);
    await cleanup.captureToken('userB', pageB);

    await expect(page.locator('#message')).toBeVisible();
    await expect(pageB.locator('#message')).toBeVisible();

    // Presence indicator renders in header (online / active / lastSeen) on both browsers
    await expect(page.getByTestId('conversation-presence')).toBeVisible();
    await expect(pageB.getByTestId('conversation-presence')).toBeVisible();
    await expect(page.getByTestId('conversation-presence')).toContainText(
      /Đang hoạt động|Đang tạm vắng|Hoạt động|Ngoại tuyến/
    );

    // Wait briefly so both browsers complete Socket.IO conversation room join before sending
    await pageB.waitForTimeout(1_500);

    // 1. User A sends a unique message and asserts NO duplicate on both browsers
    const tag = createE2ETag('MSG');
    const firstMsgText = `${tag} Xin chào User B realtime`;

    const sendMsgPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/chats\/messages\/?$/.test(new URL(res.url()).pathname)
    );

    await page.locator('#message').fill(firstMsgText);
    await page.locator('#message').press('Enter');

    const sendMsgRes = await sendMsgPromise;
    expect(sendMsgRes.ok()).toBeTruthy();
    const sentMsgBody = (await sendMsgRes.json()) as {
      _id?: string;
      id?: string;
      data?: { _id?: string; id?: string };
    };
    const firstMsgId =
      sentMsgBody._id ||
      sentMsgBody.id ||
      sentMsgBody.data?._id ||
      sentMsgBody.data?.id;
    if (firstMsgId) {
      cleanup.trackMessage(firstMsgId, 'userA');
    }

    const msgOnA = page
      .getByTestId('message-item')
      .filter({ hasText: firstMsgText });
    const msgOnB = pageB
      .getByTestId('message-item')
      .filter({ hasText: firstMsgText });

    await expect(msgOnA).toHaveCount(1, { timeout: 15_000 });
    await expect(msgOnB).toHaveCount(1, { timeout: 15_000 });

    // Confirm no late socket echo creates a duplicate bubble
    await page.waitForTimeout(1_000);
    await expect(msgOnA).toHaveCount(1);
    await expect(msgOnB).toHaveCount(1);

    // 2. User B replies to User A's message and User A receives the reply in realtime
    const replyText = `${tag} Phản hồi từ User B`;
    await msgOnB.first().hover();
    await msgOnB.first().getByTestId('message-reply-btn').click();

    const sendReplyPromise = pageB.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/chats\/messages\/?$/.test(new URL(res.url()).pathname)
    );
    await pageB.locator('#message').fill(replyText);
    await pageB.locator('#message').press('Enter');

    const sendReplyRes = await sendReplyPromise;
    expect(sendReplyRes.ok()).toBeTruthy();
    const sentReplyBody = (await sendReplyRes.json()) as {
      _id?: string;
      id?: string;
      data?: { _id?: string; id?: string };
    };
    const replyMsgId =
      sentReplyBody._id ||
      sentReplyBody.id ||
      sentReplyBody.data?._id ||
      sentReplyBody.data?.id;
    if (replyMsgId) {
      cleanup.trackMessage(replyMsgId, 'userB');
    }

    await expect(
      page.getByTestId('message-item').filter({ hasText: replyText })
    ).toHaveCount(1, { timeout: 15_000 });

    // 3. User A deletes their original message and verifies realtime deletion on both sides
    await msgOnA.first().hover();
    await msgOnA.first().getByTestId('message-delete-btn').click();

    const confirmDelete = page.getByRole('alertdialog');
    await expect(confirmDelete).toContainText('Xác nhận xóa');
    await confirmDelete.getByRole('button', { name: 'Xóa', exact: true }).click();

    if (firstMsgId) {
      await expect(page.locator(`[id="${firstMsgId}"]`)).toContainText(
        'Tin nhắn đã bị xoá.',
        { timeout: 15_000 }
      );
      await expect(pageB.locator(`[id="${firstMsgId}"]`)).toContainText(
        'Tin nhắn đã bị xoá.',
        { timeout: 15_000 }
      );
    } else {
      await expect(msgOnA).toHaveCount(0, { timeout: 15_000 });
      await expect(
        pageB.getByText('Tin nhắn đã bị xoá.').last()
      ).toBeVisible({ timeout: 15_000 });
    }
  });

  test('edge cases: whitespace guard, Shift+Enter multiline, image attachment upload, and hide/unhide conversation', async ({
    page,
    e2eMeta,
    cleanup,
    openUserBPage,
  }) => {
    await page.goto('/conversations', { waitUntil: 'domcontentloaded' });
    const tokenA = await cleanup.captureToken('userA', page);
    const conversationId = await ensureDirectConversation(
      tokenA,
      e2eMeta.userB.id
    );

    // Guarantee conversation is unhidden even if test fails mid-way
    cleanup.add('unhide conversation', async () => {
      await apiRequest(
        tokenA,
        'POST',
        `/chats/conversations/${conversationId}/unhide`,
        {}
      );
    });

    const { page: pageB } = await openUserBPage();
    await Promise.all([
      page.goto(`/conversations/${conversationId}`, {
        waitUntil: 'domcontentloaded',
      }),
      pageB.goto(`/conversations/${conversationId}`, {
        waitUntil: 'domcontentloaded',
      }),
    ]);
    await cleanup.captureToken('userB', pageB);
    await expect(pageB.getByTestId('conversation-presence')).toBeVisible();
    await pageB.waitForTimeout(1_500);

    // 1. Whitespace-only input keeps send button disabled
    const input = page.locator('#message');
    const sendBtn = page.getByTestId('conversation-send-btn');
    await input.fill('   ');
    await expect(sendBtn).toBeDisabled();

    // 2. Shift+Enter inserts newline without sending; Enter sends single multiline message
    const tag = createE2ETag('MLINE');
    await input.fill(`${tag} Dòng 1`);
    await input.press('Shift+Enter');
    await input.type('Dòng 2');

    const sendMultiPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/chats\/messages\/?$/.test(new URL(res.url()).pathname)
    );
    await input.press('Enter');
    const multiRes = await sendMultiPromise;
    expect(multiRes.ok()).toBeTruthy();
    const multiBody = (await multiRes.json()) as {
      _id?: string;
      id?: string;
      data?: { _id?: string; id?: string };
    };
    const multiId =
      multiBody._id || multiBody.id || multiBody.data?._id || multiBody.data?.id;
    if (multiId) cleanup.trackMessage(multiId, 'userA');

    await expect(
      pageB.getByTestId('message-item').filter({ hasText: `${tag} Dòng 1` })
    ).toHaveCount(1, { timeout: 15_000 });

    // 3. Send real 1x1 PNG attachment in Conversation
    await page
      .locator('input[type="file"][accept="image/*,video/*"]')
      .setInputFiles(TINY_PNG_UPLOAD);
    const imgCaption = `${tag} Ảnh đính kèm`;
    await input.fill(imgCaption);

    const sendImgPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/chats\/messages\/?$/.test(new URL(res.url()).pathname)
    );
    await sendBtn.click();
    const imgRes = await sendImgPromise;
    expect(imgRes.ok()).toBeTruthy();
    const imgBody = (await imgRes.json()) as {
      _id?: string;
      id?: string;
      data?: { _id?: string; id?: string };
    };
    const imgMsgId =
      imgBody._id || imgBody.id || imgBody.data?._id || imgBody.data?.id;
    if (imgMsgId) cleanup.trackMessage(imgMsgId, 'userA');

    await expect(
      pageB.getByTestId('message-item').filter({ hasText: imgCaption })
    ).toHaveCount(1, { timeout: 20_000 });

    // 4. Hide and Unhide Conversation via ProfileDrawer
    await page.getByTestId('conversation-drawer-trigger').click();
    const hideBtn = page.getByRole('button', { name: 'Ẩn cuộc trò chuyện' });
    await expect(hideBtn).toBeVisible({ timeout: 10_000 });
    await hideBtn.click();

    await expect(
      page.getByText('Cuộc trò chuyện đang bị ẩn').first()
    ).toBeVisible({ timeout: 15_000 });

    const unhideBtn = page.getByRole('button', { name: 'Hiện cuộc trò chuyện' });
    if (await unhideBtn.isVisible().catch(() => false)) {
      await unhideBtn.click();
    } else {
      await page.getByTestId('conversation-drawer-trigger').click();
      await page.getByRole('button', { name: 'Hiện cuộc trò chuyện' }).click();
    }
    await expect(page.locator('#message')).toBeVisible({ timeout: 15_000 });
  });

  test('group conversation: create 3-member group chat, realtime message to User B & User C, leave & delete', async ({
    page,
    e2eMeta,
    cleanup,
    openUserBPage,
    openUserCPage,
  }) => {
    test.setTimeout(90_000);

    await page.goto('/conversations', { waitUntil: 'domcontentloaded' });
    const tokenA = await cleanup.captureToken('userA', page);

    const tag = createE2ETag('GCHAT');
    const groupChatName = `${tag} Nhóm chat 3 người`;
    const groupMsgText = `${tag} Tin nhắn nhóm realtime 3 bên`;

    // 1. Verify Create Group Chat dialog opens cleanly & create 3-member group via API
    await page.getByRole('button', { name: 'Tạo trò chuyện nhóm' }).click();
    const dialog = page.getByRole('dialog');
    await expect(
      dialog.getByRole('heading', { name: 'Tạo nhóm chat mới' })
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Hủy' }).click();
    await expect(dialog).toBeHidden();

    const createRes = await apiRequest<{ _id?: string; id?: string }>(
      tokenA,
      'POST',
      '/chats/conversations',
      {
        isGroup: true,
        groupName: groupChatName,
        participants: [e2eMeta.userA.id, e2eMeta.userB.id, e2eMeta.userC.id],
      }
    );
    expect(createRes.ok).toBeTruthy();
    const convId = createRes.data?._id || createRes.data?.id;
    expect(convId).toBeTruthy();
    cleanup.trackConversation(convId!, 'userA');

    // 2. Open the group conversation on User A, User B, and User C
    const [{ page: pageB }, { page: pageC }] = await Promise.all([
      openUserBPage(),
      openUserCPage(),
    ]);

    await Promise.all([
      page.goto(`/conversations/${convId}`, { waitUntil: 'domcontentloaded' }),
      pageB.goto(`/conversations/${convId}`, { waitUntil: 'domcontentloaded' }),
      pageC.goto(`/conversations/${convId}`, { waitUntil: 'domcontentloaded' }),
    ]);

    await expect(page.getByTestId('conversation-presence')).toContainText(
      /3 thành viên/i,
      { timeout: 15_000 }
    );
    await expect(pageB.locator('#message')).toBeVisible({ timeout: 15_000 });
    await expect(pageC.locator('#message')).toBeVisible({ timeout: 15_000 });
    await pageB.waitForTimeout(1_500);

    // 3. User A sends a message -> arrives in realtime on both User B and User C
    await page.locator('#message').fill(groupMsgText);
    await page.locator('#message').press('Enter');

    await expect(
      page.getByTestId('message-item').filter({ hasText: groupMsgText })
    ).toHaveCount(1, { timeout: 15_000 });
    await expect(
      pageB.getByTestId('message-item').filter({ hasText: groupMsgText })
    ).toHaveCount(1, { timeout: 15_000 });
    await expect(
      pageC.getByTestId('message-item').filter({ hasText: groupMsgText })
    ).toHaveCount(1, { timeout: 15_000 });

    // 4. User B leaves group via ProfileDrawer
    await pageB.getByTestId('conversation-drawer-trigger').click();
    await pageB.getByRole('button', { name: 'Rời nhóm' }).click();
    const leaveDialog = pageB.getByRole('alertdialog');
    await expect(leaveDialog).toContainText('Rời nhóm?');
    await leaveDialog.getByRole('button', { name: 'Rời nhóm' }).click();
    await expect(pageB).toHaveURL(/\/conversations$/, { timeout: 15_000 });

    // 5. User A deletes the group chat via ProfileDrawer
    await page.getByTestId('conversation-drawer-trigger').click();
    await page.getByRole('button', { name: 'Xoá nhóm' }).click();
    const deleteDialog = page.getByRole('alertdialog');
    await expect(deleteDialog).toContainText('Xác nhận xoá nhóm');
    await deleteDialog.getByRole('button', { name: 'Xoá', exact: true }).click();
    await expect(page).toHaveURL(/\/conversations$/, { timeout: 15_000 });
  });
});
