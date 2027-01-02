import { AxiosError } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { getApiClient, initializeApiClient } from '../../api/client';
import { feedService } from '../../api/services/feed.service';
import { notificationService } from '../../api/services/notification.service';
import { useCommentModal } from '../../store/usePostModel';
import { GroupPermission, GroupRole, RootType } from '../../types/enums';
import { ROLE_PERMISSIONS } from '../constants';
import { categorizeError, getErrorMessage } from '../error-handlers';
import { getNotificationRoute } from '../notification-routes';
import { sharedQueryClientDefaultOptions } from '../query-client';

describe('P0 regression checks', () => {
  it('sends raw string[] payload to POST /feeds/views matching BE FeedController', async () => {
    initializeApiClient({ baseURL: 'http://localhost:4000/api/v1' });
    const postSpy = vi
      .spyOn(getApiClient(), 'post')
      .mockResolvedValueOnce(undefined);

    await feedService.trackViews(['feed-1', 'feed-2']);

    expect(postSpy).toHaveBeenCalledWith('/feeds/views', ['feed-1', 'feed-2']);
  });

  it('blocks protocol-relative and backslash open redirects in notification actionUrl', () => {
    expect(
      getNotificationRoute(
        { type: 'comment', targetId: 'post-1', actionUrl: '//evil.com/phish' } as any,
        'web',
      ),
    ).toBe('/posts/post-1');

    expect(
      getNotificationRoute(
        { type: 'comment', targetId: 'post-1', actionUrl: '/\\evil.com/phish' } as any,
        'web',
      ),
    ).toBe('/posts/post-1');

    expect(
      getNotificationRoute(
        { type: 'comment', targetId: 'post-1', actionUrl: '/\t/evil.com/phish' } as any,
        'web',
      ),
    ).toBe('/posts/post-1');

    expect(
      getNotificationRoute(
        { type: 'comment', targetId: 'post-1', actionUrl: '/\n/evil.com/phish' } as any,
        'web',
      ),
    ).toBe('/posts/post-1');

    expect(
      getNotificationRoute(
        { type: 'comment', targetId: 'post-1', actionUrl: '/posts/post-1?from=noti' } as any,
        'web',
      ),
    ).toBe('/posts/post-1?from=noti');
  });

  it('disables automatic retries for mutations and skips 4xx query retries except 408', () => {
    expect(sharedQueryClientDefaultOptions.mutations?.retry).toBe(0);

    const retryFn = sharedQueryClientDefaultOptions.queries?.retry;
    expect(typeof retryFn).toBe('function');
    if (typeof retryFn !== 'function') return;

    const makeAxiosErr = (status: number) =>
      new AxiosError('err', 'ERR_BAD_REQUEST', undefined, undefined, {
        status,
        statusText: '',
        headers: {},
        config: {} as any,
        data: {},
      });

    expect(retryFn(0, makeAxiosErr(400))).toBe(false);
    expect(retryFn(0, makeAxiosErr(404))).toBe(false);
    expect(retryFn(0, makeAxiosErr(409))).toBe(false);
    expect(retryFn(0, makeAxiosErr(429))).toBe(false);
    expect(retryFn(0, makeAxiosErr(408))).toBe(true);
    expect(retryFn(0, makeAxiosErr(503))).toBe(true);
    expect(retryFn(2, makeAxiosErr(503))).toBe(false);
  });

  it('categorizes Axios errors by HTTP status and extracts NestJS response message', () => {
    const makeErr = (status: number, message: string | string[]) =>
      new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
        status,
        statusText: '',
        headers: {},
        config: {} as any,
        data: { statusCode: status, message },
      });

    expect(categorizeError(makeErr(401, 'Invalid token'))).toBe('auth');
    expect(categorizeError(makeErr(403, 'Forbidden'))).toBe('auth');
    expect(categorizeError(makeErr(400, ['field required']))).toBe('validation');
    expect(categorizeError(makeErr(400, 'invalid auth token format'))).toBe('validation');
    expect(categorizeError(makeErr(404, 'token record not found'))).toBe('notFound');
    expect(getErrorMessage(makeErr(400, ['a', 'b']))).toBe('a, b');
    expect(categorizeError(makeErr(404, 'Not found'))).toBe('notFound');
    expect(categorizeError(makeErr(502, 'Bad gateway'))).toBe('server');
  });

  it('URL-encodes device token path parameter when deleting FCM token', async () => {
    initializeApiClient({ baseURL: 'http://localhost:4000/api/v1' });
    const deleteSpy = vi
      .spyOn(getApiClient(), 'delete')
      .mockResolvedValueOnce(undefined);

    await notificationService.removeDeviceToken('abc:def/ghi?x=1');

    expect(deleteSpy).toHaveBeenCalledWith(
      '/notifications/device-tokens/abc%3Adef%2Fghi%3Fx%3D1',
    );
  });

  it('keeps ROLE_PERMISSIONS[OWNER] deduplicated and includes INVITE_MEMBERS', () => {
    const ownerPerms = ROLE_PERMISSIONS[GroupRole.OWNER];
    expect(new Set(ownerPerms).size).toBe(ownerPerms.length);
    expect(ownerPerms).toContain(GroupPermission.INVITE_MEMBERS);
  });

  it('stores and resets userId and data in useCommentModal', () => {
    const snapshot = { id: 'p1' } as any;
    useCommentModal.getState().openModal({
      rootId: 'p1',
      rootType: RootType.POST,
      userId: 'u1',
      data: snapshot,
    });
    expect(useCommentModal.getState()).toMatchObject({
      isOpen: true,
      rootId: 'p1',
      rootType: RootType.POST,
      userId: 'u1',
      data: snapshot,
    });

    useCommentModal.getState().closeModal();
    expect(useCommentModal.getState()).toMatchObject({
      isOpen: false,
      rootId: undefined,
      rootType: undefined,
      userId: undefined,
      data: undefined,
    });
  });
});
