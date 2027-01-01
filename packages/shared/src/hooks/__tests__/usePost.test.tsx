/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { usePost, useCreatePost, useUpdatePost, useDeletePost, useGroupPosts } from '../usePost';
import { postService } from '../../api/services/post.service';
import { Audience, PostGroupStatus } from '../../types/enums';
import { queryKeys } from '../query-keys';

const api = vi.hoisted(() => ({ getCursorPage: vi.fn(), delete: vi.fn() }));

vi.mock('../../api/client', () => ({ getApiClient: () => api }));
vi.mock('../../api/services/post.service', async (importOriginal) => {
  const { postService } = await importOriginal<typeof import('../../api/services/post.service')>();
  return { postService: { ...postService, getPost: vi.fn(), createPost: vi.fn(), updatePost: vi.fn() } };
});

const createQueryClient = () => new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const createWrapper = (queryClient = createQueryClient()) =>
  ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );

describe('usePost hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches a post by id', async () => {
    const mockPost = { id: '1', content: 'Hello World' };
    vi.mocked(postService.getPost).mockResolvedValueOnce(mockPost as any);

    const { result } = renderHook(() => usePost('1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data).toEqual(mockPost);
    expect(postService.getPost).toHaveBeenCalledWith('1');
  });

  it('creates a post', async () => {
    const mockCreatedPost = { id: 'new-id', content: 'New Post' };
    vi.mocked(postService.createPost).mockResolvedValueOnce(mockCreatedPost as any);

    const { result } = renderHook(() => useCreatePost(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({
      content: 'New Post',
      audience: Audience.PUBLIC,
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(postService.createPost).toHaveBeenCalledWith({
      content: 'New Post',
      audience: Audience.PUBLIC,
    });
  });

  it('uses the group post ID for deletion and refreshes the published list', async () => {
    const remainingPosts = [
      { postId: 'snapshot-post' },
      { id: 'ordinary-post' },
      { _id: 'legacy-post' },
    ];
    const remainingIds = ['snapshot-post', 'ordinary-post', 'legacy-post'];
    api.getCursorPage
      .mockResolvedValueOnce({
        data: [{ id: 'group-entry', postId: 'target-post' }, ...remainingPosts, {}],
        hasNextPage: false,
      })
      .mockResolvedValueOnce({ data: remainingPosts, hasNextPage: false });
    api.delete.mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => ({
      posts: useGroupPosts('group', { status: PostGroupStatus.PUBLISHED }),
      deletion: useDeletePost(),
    }), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.posts.isSuccess).toBe(true));
    const posts = result.current.posts.data?.pages[0].data ?? [];
    expect(posts.map((post) => post.id)).toEqual(['target-post', ...remainingIds]);

    await act(async () => {
      await result.current.deletion.mutateAsync(posts[0].id);
    });

    expect(api.delete).toHaveBeenCalledWith('/posts/target-post');
    await waitFor(() => {
      const ids = result.current.posts.data?.pages[0].data.map((post) => post.id);
      expect(ids).toEqual(remainingIds);
    });
    expect(api.getCursorPage).toHaveBeenCalledTimes(2);
  });

  it('keeps the cached group post when deletion fails', async () => {
    const queryClient = createQueryClient();
    const key = [...queryKeys.posts.byGroup('group'), PostGroupStatus.PUBLISHED];
    const cachedPosts = { pages: [{ data: [{ id: 'target-post' }] }], pageParams: [undefined] };
    queryClient.setQueryData(key, cachedPosts);
    api.delete.mockRejectedValueOnce(new Error('Delete failed'));
    const { result } = renderHook(() => useDeletePost(), { wrapper: createWrapper(queryClient) });

    await act(async () => {
      await expect(result.current.mutateAsync('target-post')).rejects.toThrow('Delete failed');
    });

    expect(queryClient.getQueryData(key)).toEqual(cachedPosts);
  });

  it('preserves PostDTO id, media, and postStat when PATCH returns a PostSnapshotDTO shape', async () => {
    const queryClient = createQueryClient();
    const detailKey = queryKeys.posts.detail('post-1');
    const existingDetail = {
      id: 'post-1',
      userId: 'user-1',
      content: 'Before edit',
      audience: Audience.PUBLIC,
      media: [{ url: 'https://res.cloudinary.com/demo/image/upload/a.png', type: 'image' }],
      postStat: { reactions: 3, comments: 1, shares: 0 },
      reactedType: 'LIKE',
    };
    queryClient.setQueryData(detailKey, existingDetail);

    // Backend PATCH /posts/:postId returns snapshot shape (postId + mediaPreviews, no id/media/postStat)
    vi.mocked(postService.updatePost).mockResolvedValueOnce({
      postId: 'post-1',
      userId: 'user-1',
      content: 'After edit',
      audience: Audience.PUBLIC,
      mediaPreviews: existingDetail.media,
    } as any);

    const { result } = renderHook(() => useUpdatePost('post-1'), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({ content: 'After edit', audience: Audience.PUBLIC });
    });

    const cached = queryClient.getQueryData<any>(detailKey);
    expect(cached.id).toBe('post-1');
    expect(cached.content).toBe('After edit');
    expect(cached.media).toEqual(existingDetail.media);
    expect(cached.postStat).toEqual(existingDetail.postStat);
    expect(cached.reactedType).toBe('LIKE');
  });
});
