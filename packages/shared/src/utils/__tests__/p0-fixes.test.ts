import { AxiosError } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { getApiClient, initializeApiClient } from '../../api/client';
import { feedService } from '../../api/services/feed.service';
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
});
