import { ensureDirectConversation } from './helpers/api-client';
import { expect, test } from './helpers/fixtures';

test.describe('Domain 9: Mobile Responsive Viewport (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('mobile viewport renders /settings index (no redirect), Friends/Groups drawers, and Conversation back link', async ({
    page,
    e2eMeta,
    cleanup,
  }) => {
    // 1. On mobile (< 768px), /settings stays on settings index instead of redirecting to /settings/privacy
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/settings$/);
    await expect(
      page.getByRole('heading', { name: 'Cài đặt', exact: true })
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole('link', { name: /Quyền riêng tư/i }).first()
    ).toBeVisible();

    // 2. Groups mobile layout renders without overflow/crash
    await page.goto('/groups/explore', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: 'Nhóm đề xuất' })
    ).toBeVisible({ timeout: 15_000 });

    // 3. Friends mobile layout renders cleanly
    await page.goto('/friends', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: 'Tất cả bạn bè' })
    ).toBeVisible({ timeout: 15_000 });

    // 4. Conversation mobile detail renders back link a[href="/conversations"]
    const tokenA = await cleanup.captureToken('userA', page);
    const conversationId = await ensureDirectConversation(
      tokenA,
      e2eMeta.userB.id
    );
    await page.goto(`/conversations/${conversationId}`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(page.locator('#message')).toBeVisible({ timeout: 15_000 });
    const backLink = page.locator('a[href="/conversations"]').first();
    await expect(backLink).toBeVisible();
    await backLink.click();
    await expect(page).toHaveURL(/\/conversations$/);
  });
});
