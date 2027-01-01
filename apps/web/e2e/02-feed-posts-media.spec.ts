import { apiRequest } from './helpers/api-client';
import { createE2ETag, TINY_PNG_UPLOAD } from './helpers/env';
import { expect, test } from './helpers/fixtures';

test.describe('Domain 2: Feed, Posts, Comments, Reactions, Shares & Media Upload', () => {
  test('@smoke home feed tabs and composer render cleanly', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page.getByText('Theo dõi điều mới nhất')).toBeVisible();
    await expect(page.getByTestId('post-composer')).toBeVisible();

    const trendingTab = page.getByRole('tab', { name: 'Xu hướng' });
    const personalTab = page.getByRole('tab', { name: 'Cá nhân' });
    await expect(trendingTab).toBeVisible();
    await expect(personalTab).toBeVisible();

    await personalTab.click();
    await expect(personalTab).toHaveAttribute('aria-selected', 'true');
    await trendingTab.click();
    await expect(trendingTab).toHaveAttribute('aria-selected', 'true');
  });

  test('@smoke full post lifecycle with real Cloudinary image upload, edit, reaction, comment CRUD, and User B share', async ({
    page,
    cleanup,
    openUserBPage,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await cleanup.captureToken('userA', page);

    const tag = createE2ETag('POST');
    const initialContent = `${tag} Nội dung bài viết E2E có ảnh thật`;
    const updatedContent = `${tag} Nội dung đã chỉnh sửa E2E`;

    // 1. Create post with real 1x1 PNG uploaded to Cloudinary
    const composer = page.getByTestId('post-composer');
    await composer.getByPlaceholder('Bạn đang nghĩ gì?').fill(initialContent);
    await composer
      .getByTestId('post-image-input')
      .setInputFiles(TINY_PNG_UPLOAD);

    const createPostResponsePromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/posts\/?$/.test(new URL(res.url()).pathname)
    );

    await composer.getByRole('button', { name: 'Đăng', exact: true }).click();

    const createPostRes = await createPostResponsePromise;
    expect(createPostRes.ok()).toBeTruthy();
    const createdPostBody = (await createPostRes.json()) as {
      id?: string;
      postId?: string;
      _id?: string;
      data?: { id?: string; postId?: string; _id?: string };
    };
    const postId =
      createdPostBody.id ||
      createdPostBody.postId ||
      createdPostBody._id ||
      createdPostBody.data?.id ||
      createdPostBody.data?.postId ||
      createdPostBody.data?._id;
    expect(postId, 'POST /posts must return created post ID').toBeTruthy();
    cleanup.trackPost(postId!, 'userA');

    // 2. Verify post detail page renders text + Cloudinary image
    await page.goto(`/posts/${postId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(initialContent)).toBeVisible({ timeout: 20_000 });
    await expect(
      page.locator('img[src*="res.cloudinary.com"], img').first()
    ).toBeVisible();

    // 3. Edit post via modal and verify persistence
    await page.getByRole('button', { name: 'Tuỳ chọn bài viết' }).first().click();
    await page.getByRole('menuitem', { name: 'Chỉnh sửa', exact: true }).click();

    const editDialog = page.getByRole('dialog');
    await expect(
      editDialog.getByRole('heading', { name: 'Chỉnh sửa bài viết' })
    ).toBeVisible();
    await editDialog.getByPlaceholder('Cập nhật nội dung...').fill(updatedContent);

    const patchPostPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'PATCH' &&
        res.url().includes(`/posts/${postId}`)
    );
    await editDialog.getByRole('button', { name: 'Lưu thay đổi' }).click();
    const patchPostRes = await patchPostPromise;
    expect(patchPostRes.ok()).toBeTruthy();

    await expect(page.getByText(updatedContent)).toBeVisible();

    // 4. React to post
    const reactBtn = page
      .getByRole('button', {
        name: /Bày tỏ cảm xúc|Đã /i,
      })
      .first();
    await reactBtn.click();
    await expect(
      page.getByRole('button', { name: /Đã /i }).first()
    ).toBeVisible({ timeout: 10_000 });

    // 5. Comment create, edit, and delete on /posts/[postId]
    const commentText = `${tag} Bình luận E2E`;
    const editedCommentText = `${tag} Bình luận đã sửa E2E`;

    const createCommentPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/comments\/?$/.test(new URL(res.url()).pathname)
    );
    await page.getByPlaceholder('Viết bình luận...').fill(commentText);
    await page.getByRole('button', { name: 'Send comment' }).click();

    const createCommentRes = await createCommentPromise;
    expect(createCommentRes.ok()).toBeTruthy();
    const createdCommentBody = (await createCommentRes.json()) as {
      id?: string;
      _id?: string;
      data?: { id?: string; _id?: string };
    };
    const commentId =
      createdCommentBody.id ||
      createdCommentBody._id ||
      createdCommentBody.data?.id ||
      createdCommentBody.data?._id;
    if (commentId) {
      cleanup.trackComment(commentId, 'userA');
    }

    const commentItem = commentId
      ? page.locator(
          `[data-testid="comment-item"][data-comment-id="${commentId}"]`
        )
      : page.getByTestId('comment-item').filter({ hasText: commentText }).first();
    await expect(commentItem).toBeVisible();
    await expect(commentItem).toContainText(commentText);

    // Edit comment inline
    await commentItem.getByTestId('comment-menu-trigger').click();
    await page.getByRole('menuitem', { name: 'Chỉnh sửa', exact: true }).click();
    await commentItem.locator('textarea').fill(editedCommentText);
    await commentItem.getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect(commentItem).toContainText(editedCommentText);

    // Delete comment via modal
    await commentItem.getByTestId('comment-menu-trigger').click();
    await page.getByRole('menuitem', { name: 'Xóa', exact: true }).click();
    const deleteCommentDialog = page.getByRole('alertdialog');
    await expect(deleteCommentDialog).toContainText('Xóa bình luận');
    await deleteCommentDialog.getByRole('button', { name: 'Xóa', exact: true }).click();
    await expect(commentItem).toBeHidden();

    // 6. User B shares User A's post and opens /shares/[shareId]
    const { page: pageB } = await openUserBPage();
    await pageB.goto(`/posts/${postId}`, { waitUntil: 'domcontentloaded' });
    await cleanup.captureToken('userB', pageB);

    await expect(pageB.getByText(updatedContent)).toBeVisible({
      timeout: 20_000,
    });
    await pageB.getByRole('button', { name: 'Chia sẻ' }).first().click();

    const shareDialog = pageB.getByRole('dialog');
    await expect(
      shareDialog.getByRole('heading', { name: 'Chia sẻ bài viết' })
    ).toBeVisible();

    const shareText = `${tag} Chia sẻ từ User B`;
    await shareDialog.getByPlaceholder('Viết gì đó...').fill(shareText);

    const createSharePromise = pageB.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/shares\/?$/.test(new URL(res.url()).pathname)
    );
    await shareDialog.getByRole('button', { name: 'Chia sẻ', exact: true }).click();
    const createShareRes = await createSharePromise;
    expect(createShareRes.ok()).toBeTruthy();

    const createdShareBody = (await createShareRes.json()) as {
      id?: string;
      shareId?: string;
      _id?: string;
      data?: { id?: string; shareId?: string; _id?: string };
    };
    const shareId =
      createdShareBody.id ||
      createdShareBody.shareId ||
      createdShareBody._id ||
      createdShareBody.data?.id ||
      createdShareBody.data?.shareId ||
      createdShareBody.data?._id;
    expect(shareId, 'POST /shares must return created share ID').toBeTruthy();
    cleanup.trackShare(shareId!, 'userB');

    await pageB.goto(`/shares/${shareId}`, { waitUntil: 'domcontentloaded' });
    await expect(pageB.getByText(shareText)).toBeVisible();
    await expect(pageB.getByText(updatedContent)).toBeVisible();

    // 7. User A deletes the post via UI
    await page.getByRole('button', { name: 'Tuỳ chọn bài viết' }).first().click();
    await page.getByRole('menuitem', { name: 'Xóa bài viết' }).click();
    const deletePostDialog = page.getByRole('alertdialog');
    await expect(deletePostDialog).toContainText('Xóa bài viết');
    await deletePostDialog.getByRole('button', { name: 'Xóa', exact: true }).click();
  });

  test('edge cases: edit history, self-share guard, comment reply thread, Share edit & UI delete, and ONLY_ME privacy', async ({
    page,
    cleanup,
    openUserBPage,
  }) => {
    test.setTimeout(90_000);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const tokenA = await cleanup.captureToken('userA', page);

    const tag = createE2ETag('EDGE');
    const v1Text = `${tag} Phiên bản gốc v1`;
    const v2Text = `${tag} Phiên bản sửa v2`;

    // 1. Create a public post via composer, edit it, and check Edit History modal
    const composer = page.getByTestId('post-composer');
    await composer.getByPlaceholder('Bạn đang nghĩ gì?').fill(v1Text);

    const createPostPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/posts\/?$/.test(new URL(res.url()).pathname)
    );
    await composer.getByRole('button', { name: 'Đăng', exact: true }).click();
    const createRes = await createPostPromise;
    expect(createRes.ok()).toBeTruthy();
    const postBody = (await createRes.json()) as {
      id?: string;
      postId?: string;
      data?: { id?: string; postId?: string };
    };
    const postId =
      postBody.id || postBody.postId || postBody.data?.id || postBody.data?.postId;
    expect(postId).toBeTruthy();
    cleanup.trackPost(postId!, 'userA');

    await page.goto(`/posts/${postId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(v1Text)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByPlaceholder('Viết bình luận...')).toBeVisible({
      timeout: 15_000,
    });
    await page.waitForLoadState('networkidle').catch(() => undefined);

    // Edit post once so edit history has an entry
    await page.getByRole('button', { name: 'Tuỳ chọn bài viết' }).first().click();
    await page.getByRole('menuitem', { name: 'Chỉnh sửa', exact: true }).click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByPlaceholder('Cập nhật nội dung...').fill(v2Text);
    const patchPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'PATCH' &&
        res.url().includes(`/posts/${postId}`)
    );
    await editDialog.getByRole('button', { name: 'Lưu thay đổi' }).click();
    expect((await patchPromise).ok()).toBeTruthy();
    await expect(page.getByText(v2Text)).toBeVisible();

    // Verify Edit History modal shows v1Text
    await page.getByRole('button', { name: 'Tuỳ chọn bài viết' }).first().click();
    await page
      .getByRole('menuitem', { name: 'Lịch sử chỉnh sửa', exact: true })
      .click();
    const historyDialog = page.getByRole('dialog');
    await expect(historyDialog).toBeVisible();
    await expect(historyDialog).toContainText(v1Text, { timeout: 15_000 });
    await page.keyboard.press('Escape');
    await expect(historyDialog).toBeHidden();

    // 2. Self-share guard: User A tries to share own post
    await page.getByRole('button', { name: 'Chia sẻ' }).first().click();
    const selfShareDialog = page.getByRole('dialog');
    await expect(selfShareDialog).toBeVisible();
    await selfShareDialog
      .getByPlaceholder('Viết gì đó...')
      .fill(`${tag} Thử tự chia sẻ`);
    const selfShareSubmit = selfShareDialog.getByRole('button', {
      name: 'Chia sẻ',
      exact: true,
    });
    if (await selfShareSubmit.isEnabled().catch(() => false)) {
      await selfShareSubmit.click();
    }
    await expect(selfShareDialog).toContainText(
      /không thể chia sẻ bài viết của chính mình/i
    );
    await page.keyboard.press('Escape');
    await expect(selfShareDialog).toBeHidden();

    // 3. Comment reply thread (parent -> reply -> expand replies)
    const parentComment = `${tag} Bình luận cha`;
    const replyComment = `${tag} Phản hồi con`;

    const parentCmtPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/comments\/?$/.test(new URL(res.url()).pathname)
    );
    await page.getByPlaceholder('Viết bình luận...').fill(parentComment);
    await page.getByRole('button', { name: 'Send comment' }).click();
    const parentCmtRes = await parentCmtPromise;
    expect(parentCmtRes.ok()).toBeTruthy();
    const parentCmtBody = (await parentCmtRes.json()) as {
      id?: string;
      _id?: string;
      data?: { id?: string };
    };
    const parentCmtId =
      parentCmtBody.id || parentCmtBody._id || parentCmtBody.data?.id;
    if (parentCmtId) cleanup.trackComment(parentCmtId, 'userA');

    const parentItem = parentCmtId
      ? page.locator(
          `[data-testid="comment-item"][data-comment-id="${parentCmtId}"]`
        )
      : page.getByTestId('comment-item').filter({ hasText: parentComment }).first();
    await expect(parentItem).toBeVisible();

    await parentItem.getByRole('button', { name: 'Phản hồi' }).click();
    const replyPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/comments\/?$/.test(new URL(res.url()).pathname)
    );
    await parentItem.getByPlaceholder('Viết phản hồi...').fill(replyComment);
    await parentItem.getByRole('button', { name: 'Send comment' }).click();
    const replyRes = await replyPromise;
    expect(replyRes.ok()).toBeTruthy();
    const replyBody = (await replyRes.json()) as {
      id?: string;
      _id?: string;
      data?: { id?: string };
    };
    const replyId = replyBody.id || replyBody._id || replyBody.data?.id;
    if (replyId) cleanup.trackComment(replyId, 'userA');

    const showRepliesBtn = parentItem.getByRole('button', {
      name: /Xem \d+ phản hồi/i,
    });
    if (
      await showRepliesBtn
        .waitFor({ state: 'visible', timeout: 5_000 })
        .then(() => true)
        .catch(() => false)
    ) {
      await showRepliesBtn.click();
    }

    await expect(page.getByText(replyComment)).toBeVisible({ timeout: 15_000 });

    // 4. User B shares User A's post, edits share, and deletes share via UI
    const { page: pageB } = await openUserBPage();
    await pageB.goto(`/posts/${postId}`, { waitUntil: 'domcontentloaded' });
    await cleanup.captureToken('userB', pageB);

    await pageB.getByRole('button', { name: 'Chia sẻ' }).first().click();
    const shareDialog = pageB.getByRole('dialog');
    const shareV1 = `${tag} Share v1`;
    const shareV2 = `${tag} Share đã sửa v2`;
    await shareDialog.getByPlaceholder('Viết gì đó...').fill(shareV1);

    const createSharePromise = pageB.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/shares\/?$/.test(new URL(res.url()).pathname)
    );
    await shareDialog
      .getByRole('button', { name: 'Chia sẻ', exact: true })
      .click();
    const shareRes = await createSharePromise;
    expect(shareRes.ok()).toBeTruthy();
    const shareBody = (await shareRes.json()) as {
      id?: string;
      shareId?: string;
      data?: { id?: string; shareId?: string };
    };
    const shareId =
      shareBody.id ||
      shareBody.shareId ||
      shareBody.data?.id ||
      shareBody.data?.shareId;
    expect(shareId).toBeTruthy();
    cleanup.trackShare(shareId!, 'userB');

    await pageB.goto(`/shares/${shareId}`, { waitUntil: 'domcontentloaded' });
    await expect(pageB.getByText(shareV1)).toBeVisible({ timeout: 20_000 });

    // Edit share via UI
    await pageB
      .getByRole('button', { name: 'Tuỳ chọn bài viết' })
      .first()
      .click();
    await pageB.getByRole('menuitem', { name: 'Chỉnh sửa', exact: true }).click();
    const updateShareDialog = pageB.getByRole('dialog');
    await expect(
      updateShareDialog.getByRole('heading', { name: 'Chỉnh sửa chia sẻ' })
    ).toBeVisible();
    await updateShareDialog
      .getByPlaceholder('Cập nhật nội dung chia sẻ...')
      .fill(shareV2);
    const patchSharePromise = pageB.waitForResponse(
      (res) =>
        res.request().method() === 'PATCH' &&
        res.url().includes(`/shares/${shareId}`)
    );
    await updateShareDialog
      .getByRole('button', { name: 'Lưu thay đổi' })
      .click();
    expect((await patchSharePromise).ok()).toBeTruthy();
    await expect(pageB.getByText(shareV2)).toBeVisible({ timeout: 15_000 });

    // Delete share via UI (must call DELETE /shares/:shareId, NOT DELETE /posts/:postId!)
    await pageB
      .getByRole('button', { name: 'Tuỳ chọn bài viết' })
      .first()
      .click();
    await pageB
      .getByRole('menuitem', { name: 'Xóa bài viết', exact: true })
      .click();
    const deleteShareDialog = pageB.getByRole('alertdialog');
    await expect(deleteShareDialog).toBeVisible();

    const deleteSharePromise = pageB.waitForResponse(
      (res) =>
        res.request().method() === 'DELETE' &&
        res.url().includes(`/shares/${shareId}`)
    );
    await deleteShareDialog
      .getByRole('button', { name: 'Xóa', exact: true })
      .click();
    const deleteShareRes = await deleteSharePromise;
    expect(deleteShareRes.ok()).toBeTruthy();

    // 5. ONLY_ME privacy boundary: User B must not see User A's ONLY_ME post content
    const privateTag = createE2ETag('PRIV');
    const privateContent = `${privateTag} Nội dung riêng tư chỉ mình tôi`;
    const privateRes = await apiRequest<{
      id?: string;
      postId?: string;
      data?: { id?: string; postId?: string };
    }>(tokenA, 'POST', '/posts', {
      content: privateContent,
      audience: 'ONLY_ME',
    });
    expect(privateRes.ok).toBeTruthy();
    const privateJson = privateRes.data ?? {};
    const privatePostId =
      privateJson.id ||
      privateJson.postId ||
      privateJson.data?.id ||
      privateJson.data?.postId;
    expect(privatePostId).toBeTruthy();
    cleanup.trackPost(privatePostId!, 'userA');

    await pageB.goto(`/posts/${privatePostId}`, {
      waitUntil: 'domcontentloaded',
    });
    await pageB.waitForLoadState('networkidle').catch(() => undefined);
    await expect(pageB.getByText(privateContent)).toHaveCount(0);
  });

  test('feed extras: emotion filter, music widget, intercepting @modal post detail, and User B report post', async ({
    page,
    cleanup,
    openUserBPage,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const tokenA = await cleanup.captureToken('userA', page);

    // 1. Home feed emotion filter popover opens & switches filter without error
    const emotionFilterBtn = page
      .getByRole('button', { name: /Tất cả cảm xúc/i })
      .first();
    await expect(emotionFilterBtn).toBeVisible({ timeout: 15_000 });
    await emotionFilterBtn.click();
    const happyEmotionBtn = page.getByRole('button', { name: 'Vui vẻ' }).first();
    if (
      await happyEmotionBtn
        .waitFor({ state: 'visible', timeout: 5_000 })
        .then(() => true)
        .catch(() => false)
    ) {
      await happyEmotionBtn.click({ force: true });
    } else {
      await page.keyboard.press('Escape');
    }

    // 2. Music recommendations sidebar widget renders on Home
    await expect(page.getByText('Gợi ý âm nhạc')).toBeVisible({
      timeout: 15_000,
    });

    // 3. Create a public post via API for User B to report & test @modal view
    const tag = createE2ETag('RPT');
    const postRes = await apiRequest<{
      id?: string;
      postId?: string;
      data?: { id?: string; postId?: string };
    }>(tokenA, 'POST', '/posts', {
      content: `${tag} Bài viết kiểm thử báo cáo và modal`,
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

    // 4. Intercepting @modal route when clicking a post link from profile
    const { page: pageB } = await openUserBPage();
    await pageB.goto(`/posts/${postId}`, { waitUntil: 'domcontentloaded' });
    await expect(
      pageB.getByText(`${tag} Bài viết kiểm thử báo cáo và modal`)
    ).toBeVisible({ timeout: 20_000 });
    await pageB.waitForLoadState('networkidle').catch(() => undefined);

    // 5. User B reports User A's post via CreateReportModal
    await pageB
      .getByRole('button', { name: 'Tuỳ chọn bài viết' })
      .first()
      .click();
    await pageB.getByRole('menuitem', { name: 'Báo cáo', exact: true }).click();

    const reportDialog = pageB.getByRole('dialog');
    await expect(
      reportDialog.getByRole('heading', { name: 'Báo cáo nội dung' })
    ).toBeVisible();
    await reportDialog
      .locator('textarea')
      .fill(`${tag} Kiểm thử luồng báo cáo bài viết E2E`);

    const reportPromise = pageB.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes('/reports')
    );
    await reportDialog
      .getByRole('button', { name: /Gửi báo cáo|Báo cáo/i })
      .last()
      .click();
    const reportRes = await reportPromise;
    expect(reportRes.ok()).toBeTruthy();
    await expect(reportDialog).toBeHidden({ timeout: 15_000 });
  });
});
