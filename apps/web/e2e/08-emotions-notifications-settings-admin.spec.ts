import { expect, test } from './helpers/fixtures';

test.describe('Domain 8: Emotions, Notifications, Settings & Admin Dashboard', () => {
  test('@smoke Emotions dashboard & optional detail route render cleanly', async ({
    page,
  }) => {
    await page.goto('/emotions', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', {
        name: /Hiểu rõ nhịp cảm xúc của bạn/i,
      })
    ).toBeVisible({ timeout: 20_000 });

    await expect(page.getByText('Xu hướng cảm xúc', { exact: true })).toBeVisible();
    await expect(page.getByText('Phân bố cảm xúc', { exact: true })).toBeVisible();
    await expect(page.getByText('Gợi ý hành động', { exact: true })).toBeVisible();
    await expect(page.getByText('Lịch sử cảm xúc', { exact: true })).toBeVisible();

    // If user has emotion history entries, verify detail page loads cleanly
    const detailLink = page.locator('a[href^="/emotions/"]').first();
    if (await detailLink.isVisible().catch(() => false)) {
      await detailLink.click();
      await expect(page).toHaveURL(/\/emotions\/.+\?.*targetType=/, {
        timeout: 30_000,
      });
      await expect(
        page.getByRole('heading', { name: 'Phân tích cảm xúc chi tiết' })
      ).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'Phản hồi về phân tích cảm xúc' })
      ).toBeVisible();
    }
  });

  test('@smoke Notifications center and all 5 filter tabs render cleanly', async ({
    page,
  }) => {
    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: 'Thông báo', exact: true })
    ).toBeVisible({ timeout: 20_000 });

    const tabList = page.getByRole('tablist', { name: 'Bộ lọc thông báo' });
    await expect(tabList).toBeVisible();

    const tabs = [
      'Tất cả',
      'Chưa đọc',
      'Kiểm duyệt',
      'Hỗ trợ & Sức khỏe',
      'Tương tác',
    ];
    for (const tabName of tabs) {
      const tab = tabList.getByRole('tab', { name: tabName });
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
    }
  });

  test('@smoke Settings routes render cleanly and notification preference toggle persists & restores', async ({
    page,
  }) => {
    // Desktop /settings redirects to /settings/privacy
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/settings\/privacy/, { timeout: 30_000 });
    await expect(
      page.getByRole('heading', { name: 'Quyền riêng tư', exact: true })
    ).toBeVisible();

    // Policy documents
    await page.goto('/settings/privacy-policy', {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByRole('heading', { name: /Chính sách quyền riêng tư/i })
    ).toBeVisible();

    await page.goto('/settings/terms-of-service', {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByRole('heading', { name: /Điều khoản sử dụng/i })
    ).toBeVisible();

    // Activity logs
    await page.goto('/settings/activity', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: 'Nhật ký hoạt động' })
    ).toBeVisible();

    // Moderation history (Moderation Records)
    await page.goto('/settings/moderation-history', {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByRole('heading', { name: 'Lịch sử kiểm duyệt' })
    ).toBeVisible();

    // Support
    await page.goto('/settings/support', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: 'Trợ giúp & Hỗ trợ' })
    ).toBeVisible();

    // Notification settings: toggle one switch and restore original value
    await page.goto('/settings/notification-settings', {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByRole('heading', { name: 'Cài đặt thông báo' })
    ).toBeVisible();

    const mentionSwitch = page.getByRole('switch', { name: 'Lượt nhắc đến' });
    await expect(mentionSwitch).toBeVisible({ timeout: 15_000 });
    const initialState = await mentionSwitch.getAttribute('data-state');
    const toggledState = initialState === 'checked' ? 'unchecked' : 'checked';

    try {
      const patchPromise = page.waitForResponse(
        (res) =>
          res.request().method() === 'PATCH' &&
          res.url().includes('/notifications/preferences')
      );
      await mentionSwitch.click();
      expect((await patchPromise).ok()).toBeTruthy();
      await expect(mentionSwitch).toHaveAttribute('data-state', toggledState);
    } finally {
      // Always restore original preference state
      const currentState = await mentionSwitch.getAttribute('data-state');
      if (currentState !== initialState) {
        const restorePromise = page
          .waitForResponse(
            (res) =>
              res.request().method() === 'PATCH' &&
              res.url().includes('/notifications/preferences'),
            { timeout: 10_000 }
          )
          .catch(() => null);
        await mentionSwitch.click();
        await restorePromise;
      }
    }
  });

  test('Admin Dashboard routes render cleanly when E2E_ADMIN_EMAIL is configured', async ({
    e2eMeta,
    openAdminPage,
  }) => {
    test.skip(
      !e2eMeta.admin,
      'Skipped: E2E_ADMIN_EMAIL is not configured in .env.e2e.local (backend seed users only carry role "user").'
    );

    const adminSession = await openAdminPage();
    expect(adminSession).not.toBeNull();
    const { page: adminPage } = adminSession!;

    const routes: Array<{ path: string; heading: string }> = [
      { path: '/admin/dashboard', heading: 'Tổng quan hệ thống' },
      { path: '/admin/users', heading: 'Quản lý người dùng' },
      { path: '/admin/posts', heading: 'Quản lý nội dung' },
      { path: '/admin/groups', heading: 'Quản lý nhóm' },
      { path: '/admin/moderations', heading: 'Kiểm duyệt nội dung' },
      { path: '/admin/emotions', heading: 'Cảm xúc cộng đồng' },
      { path: '/admin/musics', heading: 'Quản lý nhạc' },
    ];

    for (const route of routes) {
      await adminPage.goto(route.path, { waitUntil: 'domcontentloaded' });
      await expect(
        adminPage.getByRole('heading', { name: route.heading })
      ).toBeVisible({ timeout: 20_000 });
    }
  });

  test('edge cases: privacy #proactive-ai persistence, activity & moderation filters, and invalid emotion 404 handling', async ({
    page,
  }) => {
    // 1. /settings/privacy #proactive-ai switch persists across reload & restores
    await page.goto('/settings/privacy', { waitUntil: 'domcontentloaded' });
    const proactiveSwitch = page.locator('#proactive-ai');
    await expect(proactiveSwitch).toBeVisible({ timeout: 15_000 });
    const initialState = await proactiveSwitch.getAttribute('data-state');
    const toggledState = initialState === 'checked' ? 'unchecked' : 'checked';

    try {
      const patchPromise = page.waitForResponse(
        (res) =>
          res.request().method() === 'PATCH' &&
          /\/api\/v1\/users\/?$/.test(new URL(res.url()).pathname)
      );
      await proactiveSwitch.click();
      expect((await patchPromise).ok()).toBeTruthy();
      await expect(proactiveSwitch).toHaveAttribute('data-state', toggledState);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('#proactive-ai')).toHaveAttribute(
        'data-state',
        toggledState,
        { timeout: 15_000 }
      );
    } finally {
      const current = await page
        .locator('#proactive-ai')
        .getAttribute('data-state')
        .catch(() => null);
      if (current && current !== initialState) {
        const restorePromise = page
          .waitForResponse(
            (res) =>
              res.request().method() === 'PATCH' &&
              /\/api\/v1\/users\/?$/.test(new URL(res.url()).pathname),
            { timeout: 10_000 }
          )
          .catch(() => null);
        await page.locator('#proactive-ai').click();
        await restorePromise;
      }
    }

    // 2. /settings/activity quick-range filters and refresh work without error
    await page.goto('/settings/activity', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: '7 ngày' }).click();
    await page.getByRole('button', { name: '30 ngày' }).click();
    await page.getByRole('button', { name: 'Xóa lọc' }).click();
    await page.getByRole('button', { name: 'Làm mới' }).click();

    // 3. /settings/moderation-history refresh & filter reset work without error
    await page.goto('/settings/moderation-history', {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('button', { name: 'Làm mới' }).click();
    const resetModFilterBtn = page.getByRole('button', {
      name: 'Đặt lại bộ lọc',
    });
    if (await resetModFilterBtn.isVisible().catch(() => false)) {
      await resetModFilterBtn.click();
    }

    // 4. Invalid /emotions/[id] without targetType renders Not Found cleanly (must NOT 500 crash!)
    const invalidEmotionRes = await page.goto('/emotions/nonexistent-e2e-id', {
      waitUntil: 'domcontentloaded',
    });
    expect(invalidEmotionRes?.status()).toBeLessThan(500);
    await expect(page.getByText(/404|không tìm thấy/i).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
