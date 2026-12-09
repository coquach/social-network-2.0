import type { PostSnapshotDTO, Emotion } from '@repo/shared';
import { useSearchPosts } from '@repo/shared';
import { FlashList } from '@shopify/flash-list';
import React from 'react';
import { Keyboard, View } from 'react-native';

import { EmptySearchState } from '~/components/search/empty-search-state';
import type { FilterOrder } from '~/components/search/search-filter-sheet';
import { SearchLoading } from '~/components/search/search-loading';
import { SearchPostItem } from '~/components/search/search-post-item';

const ItemSeparator = () => <View style={{ height: 16 }} />;

const CONTENT_CONTAINER_STYLE = {
  paddingHorizontal: 20,
  paddingTop: 12,
  paddingBottom: 40,
};

type Props = {
  query: string;
  emotion?: Emotion;
  sortOrder: FilterOrder;
};

export function PostSearchResult({ query, emotion, sortOrder }: Props) {
  const normalizedQuery = query.trim();
  const search = useSearchPosts({
    query: normalizedQuery,
    emotion,
    sortBy: 'createdAt',
    sortOrder: sortOrder === 'ASC' ? 'ASC' : 'DESC',
  });

  const posts = React.useMemo(
    () => search.data?.pages.flatMap((page) => page.data ?? []) ?? [],
    [search.data],
  );

  const keyExtractor = React.useCallback(
    (item: PostSnapshotDTO) => item.postId,
    [],
  );

  const renderItem = React.useCallback(
    ({ item }: { item: PostSnapshotDTO }) => <SearchPostItem post={item} />,
    [],
  );

  const handleEndReached = React.useCallback(() => {
    if (search.hasNextPage && !search.isFetchingNextPage) {
      void search.fetchNextPage();
    }
  }, [search]);

  const handleScrollBeginDrag = React.useCallback(() => {
    Keyboard.dismiss();
  }, []);

  if (search.isLoading) {
    return <SearchLoading count={3} />;
  }

  if (!posts.length) {
    return (
      <EmptySearchState
        message="Không tìm thấy bài viết"
        icon="document-outline"
      />
    );
  }

  return (
    <FlashList
      data={posts}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      contentContainerStyle={CONTENT_CONTAINER_STYLE}
      ItemSeparatorComponent={ItemSeparator}
      onEndReached={handleEndReached}
      onEndReachedThreshold={0.6}
      drawDistance={600}
      removeClippedSubviews
      showsVerticalScrollIndicator={false}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      onScrollBeginDrag={handleScrollBeginDrag}
    />
  );
}

export default React.memo(PostSearchResult);
