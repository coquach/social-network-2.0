import type { CursorPageResponse } from '../types/common.types';

/**
 * Safely resolves the next cursor for React Query `useInfiniteQuery`.
 * Stops pagination when:
 * - `hasNextPage` is false or `nextCursor` is missing,
 * - the last page returned no items, or
 * - the backend repeats a `nextCursor` already seen in previous pages (prevents infinite fetch loops).
 */
export function getSafeNextCursor<T>(
  lastPage: Pick<CursorPageResponse<T>, 'data' | 'nextCursor'> & {
    hasNextPage?: boolean;
  },
  allPages: Array<Pick<CursorPageResponse<T>, 'nextCursor'>>,
): string | undefined {
  if (lastPage.hasNextPage === false) {
    return undefined;
  }

  const nextCursor = lastPage.nextCursor ?? undefined;
  if (!nextCursor) {
    return undefined;
  }

  if (!Array.isArray(lastPage.data) || lastPage.data.length === 0) {
    return undefined;
  }

  const previousPages = allPages.slice(0, -1);
  if (previousPages.some((page) => page.nextCursor === nextCursor)) {
    return undefined;
  }

  return nextCursor;
}
