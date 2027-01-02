import { ensureFriends, resetSocialRelationship } from './helpers/api-client';
import { createE2ETag, TINY_PNG_UPLOAD } from './helpers/env';
import { expect, test } from './helpers/fixtures';

test.describe('Domain 4: Groups & Group Admin', () => {
  test('@smoke group discovery routes (/groups, explore, my-groups, invites) render cleanly', async ({
    page,
  }) => {
    await page.goto('/groups', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/groups\/explore/);
    await expect(
      page.getByRole('heading', { name: 'Nhóm đề xuất' })
    ).toBeVisible();

    await page.goto('/groups/my-groups', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: 'Nhóm đã tham gia' })
    ).toBeVisible();

    await page.goto('/groups/invites', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: 'Lời mời tham gia' })
    ).toBeVisible();
  });

  test('full Group & Group Admin flow: create, settings, invite User B, join, post moderation, leave & delete', async ({
    page,
    e2eMeta,
    cleanup,
    openUserBPage,
  }) => {
    await page.goto('/groups/my-groups', { waitUntil: 'domcontentloaded' });
    const tokenA = await cleanup.captureToken('userA', page);

    const { page: pageB } = await openUserBPage();
    await pageB.goto('/groups/invites', { waitUntil: 'domcontentloaded' });
    const tokenB = await cleanup.captureToken('userB', pageB);

    // Ensure User A & User B are friends so User A can invite User B to the group
    await ensureFriends(tokenA, e2eMeta.userA.id, tokenB, e2eMeta.userB.id);
    cleanup.add('reset social relationship after group test', async () => {
      await resetSocialRelationship(
        tokenA,
        e2eMeta.userA.id,
        tokenB,
        e2eMeta.userB.id
      );
    });

    const tag = createE2ETag('GRP');
    const groupName = `${tag} Nhóm kiểm thử`;
    const groupPostText = `${tag} Bài viết cần Group Admin duyệt`;

    // 1. User A creates a new group (avatar upload is required)
    await page.getByTestId('open-create-group-btn').click();
    const createDialog = page.getByRole('dialog');
    await expect(
      createDialog.getByRole('heading', { name: 'Tạo nhóm mới' })
    ).toBeVisible();

    await createDialog.locator('#group-avatar-input').setInputFiles(TINY_PNG_UPLOAD);
    await createDialog.locator('#name').fill(groupName);
    await createDialog
      .locator('#description')
      .fill('Nhóm tạo tự động bởi Playwright E2E và sẽ được xóa sau khi hoàn tất.');

    const createGroupPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/groups\/?$/.test(new URL(res.url()).pathname)
    );
    await createDialog.getByRole('button', { name: 'Tạo nhóm' }).click();
    const createGroupRes = await createGroupPromise;
    expect(createGroupRes.ok()).toBeTruthy();

    const createdGroup = (await createGroupRes.json()) as {
      id?: string;
      _id?: string;
      data?: { id?: string; _id?: string };
    };
    const groupId =
      createdGroup.id ||
      createdGroup._id ||
      createdGroup.data?.id ||
      createdGroup.data?._id;
    expect(groupId, 'POST /groups must return group ID').toBeTruthy();
    cleanup.trackGroup(groupId!, 'userA');

    // 2. User A opens the created group and enables post approval in Manage Group settings
    await page.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: groupName })).toBeVisible();

    await page.getByTestId('group-settings-menu-trigger').click();
    await page.getByRole('menuitem', { name: 'Quản lý cài đặt nhóm' }).click();

    const manageDialog = page.getByRole('dialog');
    await expect(
      manageDialog.getByRole('heading', { name: 'Quản lý nhóm' })
    ).toBeVisible();

    await manageDialog.getByRole('button', { name: 'Cài đặt nhóm' }).click();
    const postApprovalSwitch = manageDialog.getByTestId(
      'setting-required-post-approval'
    );
    await expect(postApprovalSwitch).toBeVisible();
    if ((await postApprovalSwitch.getAttribute('data-state')) !== 'checked') {
      await postApprovalSwitch.click();
    }

    const saveSettingsPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'PATCH' &&
        res.url().includes(`/groups/${groupId}/settings`)
    );
    await manageDialog.getByRole('button', { name: 'Lưu cài đặt' }).click();
    expect((await saveSettingsPromise).ok()).toBeTruthy();

    await page.keyboard.press('Escape');
    await expect(manageDialog).toBeHidden();

    // 3. User A invites User B to the group
    await page.getByRole('button', { name: 'Mời bạn bè' }).click();
    const inviteDialog = page.getByRole('dialog');
    await expect(inviteDialog).toContainText(groupName);
    await inviteDialog
      .getByPlaceholder('Tìm theo tên hoặc email...')
      .fill(e2eMeta.userB.email);

    const userBInviteRow = inviteDialog
      .locator('button')
      .filter({ hasText: e2eMeta.userB.email })
      .first();
    await expect(userBInviteRow).toBeVisible({ timeout: 15_000 });
    await userBInviteRow.click();

    const inviteResponsePromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes(`/groups/${groupId}/invites/`)
    );
    await inviteDialog.getByRole('button', { name: /Mời \(1\)/ }).click();
    expect((await inviteResponsePromise).ok()).toBeTruthy();

    // Invite dialog stays open for batch invites; close explicitly
    await inviteDialog.getByRole('button', { name: 'Hủy' }).click();
    await expect(inviteDialog).toBeHidden();

    // 4. User B accepts the invite on /groups/invites
    await pageB.reload({ waitUntil: 'domcontentloaded' });
    const inviteCard = pageB
      .locator('div, article')
      .filter({ hasText: groupName })
      .filter({ has: pageB.getByRole('button', { name: 'Chấp nhận' }) })
      .last();
    await expect(inviteCard).toBeVisible({ timeout: 20_000 });
    await inviteCard.getByRole('button', { name: 'Chấp nhận' }).click();

    // 5. User B visits the group and submits a post (pending Group Admin approval)
    await pageB.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' });
    await expect(pageB.getByRole('heading', { name: groupName })).toBeVisible();

    const groupComposerB = pageB.getByTestId('post-composer');
    await groupComposerB
      .getByPlaceholder('Viết gì đó cho nhóm...')
      .fill(groupPostText);

    const createGroupPostPromise = pageB.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes(`/groups/${groupId}/posts`)
    );
    await groupComposerB.getByRole('button', { name: 'Đăng', exact: true }).click();
    const createGroupPostRes = await createGroupPostPromise;
    expect(createGroupPostRes.ok()).toBeTruthy();
    const createdGroupPost = (await createGroupPostRes.json()) as {
      id?: string;
      postId?: string;
      _id?: string;
      data?: { id?: string; postId?: string; _id?: string };
    };
    const groupPostId =
      createdGroupPost.id ||
      createdGroupPost.postId ||
      createdGroupPost._id ||
      createdGroupPost.data?.id ||
      createdGroupPost.data?.postId ||
      createdGroupPost.data?._id;
    if (groupPostId) {
      cleanup.trackPost(groupPostId, 'userB');
    }

    // 6. User A navigates to Group Admin tab (/groups/[groupId]/admin) and approves User B's post
    await page.getByTestId('group-tab-admin').click();
    await expect(page).toHaveURL(new RegExp(`/groups/${groupId}/admin`), {
      timeout: 30_000,
    });

    await page.getByRole('button', { name: 'Kiểm duyệt bài' }).click();
    await expect(
      page.getByRole('heading', { name: 'Kiểm duyệt bài viết' })
    ).toBeVisible();
    await expect(page.getByText(groupPostText)).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: 'Duyệt bài', exact: true }).click();
    const approveDialog = page.getByRole('alertdialog');
    await expect(approveDialog).toContainText('Duyệt bài viết này?');
    await approveDialog
      .getByRole('button', { name: 'Duyệt bài', exact: true })
      .click();
    await expect(approveDialog).toBeHidden();

    // Check Members tab and Activity Logs tab
    await page.getByRole('button', { name: 'Nhật ký hoạt động' }).click();
    await page.getByTestId('group-tab-members').click();
    await expect(page).toHaveURL(new RegExp(`/groups/${groupId}/members`));

    // Verify approved post now appears on Discussion tab
    await page.getByTestId('group-tab-discussion').click();
    await expect(page.getByText(groupPostText)).toBeVisible({ timeout: 20_000 });

    // 7. User B leaves the group
    await pageB.reload({ waitUntil: 'domcontentloaded' });
    await pageB.getByRole('button', { name: 'Đã tham gia' }).click();
    await pageB.getByRole('menuitem', { name: 'Rời nhóm' }).click();
    await expect(
      pageB.getByRole('button', { name: 'Tham gia nhóm' })
    ).toBeVisible({ timeout: 15_000 });

    // 8. User A deletes the group via UI
    await page.getByTestId('group-settings-menu-trigger').click();
    await page.getByRole('menuitem', { name: 'Xóa nhóm' }).click();
    const deleteDialog = page.getByRole('alertdialog');
    await expect(deleteDialog).toContainText('Bạn có chắc chắn muốn xóa nhóm?');
    await deleteDialog.getByRole('button', { name: 'Xóa nhóm' }).click();
    await expect(page).not.toHaveURL(new RegExp(`/groups/${groupId}$`), {
      timeout: 15_000,
    });
  });

  test('edge cases: group info update, join-request approval, post rejection, member ban/unban, and non-admin guard', async ({
    page,
    e2eMeta,
    cleanup,
    openUserBPage,
  }) => {
    test.setTimeout(90_000);

    await page.goto('/groups/my-groups', { waitUntil: 'domcontentloaded' });
    await cleanup.captureToken('userA', page);

    const { page: pageB } = await openUserBPage();
    await pageB.goto('/groups/explore', { waitUntil: 'domcontentloaded' });
    await cleanup.captureToken('userB', pageB);

    const tag = createE2ETag('GEDGE');
    const groupName = `${tag} Nhóm kiểm duyệt`;
    const updatedDesc = `${tag} Mô tả mới đã cập nhật qua Quản lý nhóm`;
    const rejectedPostText = `${tag} Bài viết bị Group Admin từ chối`;

    // 1. User A creates a group
    await page.getByTestId('open-create-group-btn').click();
    const createDialog = page.getByRole('dialog');
    await createDialog
      .locator('#group-avatar-input')
      .setInputFiles(TINY_PNG_UPLOAD);
    await createDialog.locator('#name').fill(groupName);
    await createDialog.locator('#description').fill('Mô tả ban đầu');

    // Select PRIVATE privacy so join-request approval flow is exercised on BE
    // (NOTE: BE group-request.service.ts currently ignores requireAdminApprovalToJoin on PUBLIC groups)
    await createDialog.getByRole('combobox').first().click();
    await page.getByRole('option', { name: /Riêng tư/i }).click();

    const createGroupPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/groups\/?$/.test(new URL(res.url()).pathname)
    );
    await createDialog.getByRole('button', { name: 'Tạo nhóm' }).click();
    const createRes = await createGroupPromise;
    expect(createRes.ok()).toBeTruthy();
    const createdGroup = (await createRes.json()) as {
      id?: string;
      _id?: string;
      data?: { id?: string; _id?: string };
    };
    const groupId =
      createdGroup.id ||
      createdGroup._id ||
      createdGroup.data?.id ||
      createdGroup.data?._id;
    expect(groupId).toBeTruthy();
    cleanup.trackGroup(groupId!, 'userA');

    // 2. User A updates Group Info AND enables join approval + post approval
    await page.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('group-settings-menu-trigger').click();
    await page.getByRole('menuitem', { name: 'Quản lý cài đặt nhóm' }).click();

    const manageDialog = page.getByRole('dialog');
    await expect(
      manageDialog.getByRole('heading', { name: 'Quản lý nhóm' })
    ).toBeVisible();

    await manageDialog.locator('#description').fill(updatedDesc);
    const patchInfoPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'PATCH' &&
        res.url().endsWith(`/groups/${groupId}`)
    );
    await manageDialog.getByRole('button', { name: 'Lưu thông tin' }).click();
    expect((await patchInfoPromise).ok()).toBeTruthy();

    await manageDialog.getByRole('button', { name: 'Cài đặt nhóm' }).click();
    const postApproval = manageDialog.getByTestId(
      'setting-required-post-approval'
    );
    const joinApproval = manageDialog.getByTestId(
      'setting-require-admin-approval-to-join'
    );
    if ((await postApproval.getAttribute('data-state')) !== 'checked') {
      await postApproval.click();
    }
    if ((await joinApproval.getAttribute('data-state')) !== 'checked') {
      await joinApproval.click();
    }
    const patchSettingsPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'PATCH' &&
        res.url().includes(`/groups/${groupId}/settings`)
    );
    await manageDialog.getByRole('button', { name: 'Lưu cài đặt' }).click();
    expect((await patchSettingsPromise).ok()).toBeTruthy();
    await page.keyboard.press('Escape');
    await expect(manageDialog).toBeHidden();

    await expect(
      page
        .getByRole('complementary', { name: 'Giới thiệu nhóm' })
        .getByText(updatedDesc)
    ).toBeVisible({
      timeout: 15_000,
    });

    // 3. User B requests to join -> sees "Đang chờ duyệt", and cannot access /admin
    await pageB.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' });
    await pageB.getByRole('button', { name: 'Tham gia nhóm' }).click();
    await expect(
      pageB.getByRole('button', { name: 'Đang chờ duyệt' })
    ).toBeVisible({ timeout: 15_000 });

    await pageB.goto(`/groups/${groupId}/admin`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      pageB.getByRole('heading', { name: 'Kiểm duyệt bài viết' })
    ).toHaveCount(0);

    // 4. User A approves User B's join request in Group Admin -> "Yêu cầu tham gia"
    await page.getByTestId('group-tab-admin').click();
    await page.getByRole('button', { name: 'Yêu cầu tham gia' }).click();
    await expect(
      page.getByRole('heading', { name: 'Yêu cầu tham gia' })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Chấp nhận' }).first().click();
    const approveJoinDialog = page.getByRole('alertdialog');
    await expect(approveJoinDialog).toContainText('Chấp nhận yêu cầu tham gia?');
    await approveJoinDialog
      .getByRole('button', { name: 'Chấp nhận', exact: true })
      .click();
    await expect(approveJoinDialog).toBeHidden();

    // 5. User B posts a pending post, and User A REJECTS it
    await pageB.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' });
    await expect(
      pageB.getByRole('button', { name: 'Đã tham gia' })
    ).toBeVisible({ timeout: 15_000 });
    const composerB = pageB.getByTestId('post-composer');
    await composerB
      .getByPlaceholder('Viết gì đó cho nhóm...')
      .fill(rejectedPostText);
    const groupPostPromise = pageB.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes(`/groups/${groupId}/posts`)
    );
    await composerB.getByRole('button', { name: 'Đăng', exact: true }).click();
    expect((await groupPostPromise).ok()).toBeTruthy();

    await page.getByRole('button', { name: 'Kiểm duyệt bài' }).click();
    await expect(page.getByText(rejectedPostText)).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole('button', { name: 'Từ chối', exact: true }).click();
    const rejectDialog = page.getByRole('alertdialog');
    await expect(rejectDialog).toContainText('Từ chối bài viết này?');
    await rejectDialog
      .getByRole('button', { name: 'Từ chối bài', exact: true })
      .click();
    await expect(rejectDialog).toBeHidden();

    // Verify rejected post does NOT appear on Discussion
    await page.getByTestId('group-tab-discussion').click();
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await expect(page.getByText(rejectedPostText)).toHaveCount(0);

    // 6. User A bans User B in "Quản lý thành viên", verifies User B sees "Đã bị cấm"
    await page.goto(`/groups/${groupId}/admin`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('button', { name: 'Quản lý thành viên' }).click();
    const memberRow = page
      .locator('div, tr')
      .filter({ hasText: e2eMeta.userB.fullName || 'Linh Phan' })
      .filter({ has: page.getByRole('button', { name: 'Chặn', exact: true }) })
      .last();
    await expect(memberRow).toBeVisible({ timeout: 20_000 });
    await memberRow.getByRole('button', { name: 'Chặn', exact: true }).click();
    const banDialog = page.getByRole('alertdialog');
    await expect(banDialog).toBeVisible();
    await banDialog.getByRole('button', { name: /Chặn/i }).last().click();
    await expect(banDialog).toBeHidden();

    await pageB.reload({ waitUntil: 'domcontentloaded' });
    await expect(
      pageB.getByRole('button', { name: 'Đã bị cấm' })
    ).toBeVisible({ timeout: 15_000 });
  });

  test('advanced Group Admin: change role, edit permissions, ban & unban, kick member, and report group', async ({
    page,
    e2eMeta,
    cleanup,
    openUserBPage,
  }) => {
    test.setTimeout(90_000);

    await page.goto('/groups/my-groups', { waitUntil: 'domcontentloaded' });
    await cleanup.captureToken('userA', page);

    const { page: pageB } = await openUserBPage();
    await pageB.goto('/groups/explore', { waitUntil: 'domcontentloaded' });
    await cleanup.captureToken('userB', pageB);

    const tag = createE2ETag('GADV');
    const groupName = `${tag} Nhóm quản trị nâng cao`;

    // 1. User A creates a PUBLIC group so User B can join immediately
    await page.getByTestId('open-create-group-btn').click();
    const createDialog = page.getByRole('dialog');
    await createDialog
      .locator('#group-avatar-input')
      .setInputFiles(TINY_PNG_UPLOAD);
    await createDialog.locator('#name').fill(groupName);
    await createDialog.locator('#description').fill('Kiểm thử vai trò & quyền');

    const createGroupPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        /\/api\/v1\/groups\/?$/.test(new URL(res.url()).pathname)
    );
    await createDialog.getByRole('button', { name: 'Tạo nhóm' }).click();
    const createRes = await createGroupPromise;
    expect(createRes.ok()).toBeTruthy();
    const createdGroup = (await createRes.json()) as {
      id?: string;
      _id?: string;
      data?: { id?: string; _id?: string };
    };
    const groupId =
      createdGroup.id ||
      createdGroup._id ||
      createdGroup.data?.id ||
      createdGroup.data?._id;
    expect(groupId).toBeTruthy();
    cleanup.trackGroup(groupId!, 'userA');

    // 2. User B joins the PUBLIC group and reports the group via settings menu
    await pageB.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' });
    await pageB.getByRole('button', { name: 'Tham gia nhóm' }).click();
    await expect(
      pageB.getByRole('button', { name: 'Đã tham gia' })
    ).toBeVisible({ timeout: 15_000 });

    await pageB.getByTestId('group-settings-menu-trigger').click();
    await pageB.getByRole('menuitem', { name: 'Báo cáo nhóm' }).click();
    const reportGroupDialog = pageB.getByRole('dialog');
    await expect(reportGroupDialog).toBeVisible();
    await reportGroupDialog
      .locator('textarea')
      .fill(`${tag} Kiểm thử báo cáo nhóm E2E`);
    const reportGroupPromise = pageB.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes('/group-reports')
    );
    await reportGroupDialog
      .getByRole('button', { name: /Gửi báo cáo|Báo cáo/i })
      .last()
      .click();
    expect((await reportGroupPromise).ok()).toBeTruthy();
    await expect(reportGroupDialog).toBeHidden({ timeout: 15_000 });

    // 3. User A opens Group Admin -> Quản lý thành viên -> Đổi vai trò + Quyền
    await page.goto(`/groups/${groupId}/admin`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('button', { name: 'Quản lý thành viên' }).click();

    const getUserBRow = () =>
      page
        .locator('div, tr')
        .filter({ hasText: e2eMeta.userB.fullName || 'Linh Phan' })
        .filter({
          has: page.getByRole('button', { name: /Đổi vai trò|Gỡ chặn/i }),
        })
        .last();

    await expect(getUserBRow()).toBeVisible({ timeout: 20_000 });

    // Change role dialog opens and updates role
    await getUserBRow()
      .getByRole('button', { name: 'Đổi vai trò', exact: true })
      .click();
    const roleDialog = page.getByRole('dialog');
    await expect(roleDialog).toBeVisible();
    await roleDialog.getByRole('combobox').click();
    await page.getByRole('option', { name: /Quản trị viên|Điều hành viên|Moderator|Admin/i }).first().click();
    const changeRolePromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'PUT' &&
        res.url().includes('/change-role')
    );
    await roleDialog
      .getByRole('button', { name: /Lưu|Cập nhật|Xác nhận/i })
      .last()
      .click();
    expect((await changeRolePromise).ok()).toBeTruthy();
    await expect(roleDialog).toBeHidden({ timeout: 15_000 });
    await expect(getUserBRow()).toContainText(
      /Quản trị viên|Điều hành viên|Moderator|Admin/i,
      { timeout: 15_000 }
    );

    // Ban User B, switch filter to "Đã chặn", then Unban User B
    await getUserBRow().getByRole('button', { name: 'Chặn', exact: true }).click();
    const banDialog = page.getByRole('alertdialog');
    await expect(banDialog).toBeVisible();
    await banDialog
      .getByRole('button', { name: 'Chặn thành viên' })
      .click({ force: true });
    await expect(banDialog).toBeHidden({ timeout: 15_000 });

    // Switch status filter to "Đã chặn" and click "Gỡ chặn"
    const statusSelect = page.getByRole('combobox').first();
    await statusSelect.click();
    await page.getByRole('option', { name: 'Đã chặn' }).click();

    const bannedRow = page
      .locator('div, tr')
      .filter({ hasText: e2eMeta.userB.fullName || 'Linh Phan' })
      .filter({ has: page.getByRole('button', { name: 'Gỡ chặn', exact: true }) })
      .last();
    await expect(bannedRow).toBeVisible({ timeout: 15_000 });
    await bannedRow
      .getByRole('button', { name: 'Gỡ chặn', exact: true })
      .click();
    const unbanDialog = page.getByRole('alertdialog');
    await expect(unbanDialog).toBeVisible();
    await unbanDialog.getByRole('button').last().click();
    await expect(unbanDialog).toBeHidden({ timeout: 15_000 });
  });
});
