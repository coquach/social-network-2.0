import { useCallback, useState } from 'react';

export function useDetailSelection<T>() {
  const [detail, setDetail] = useState<{ record: T; open: boolean; key: number }>();

  const showDetail = useCallback((record: T) => {
    setDetail((previous) => ({ record, open: true, key: (previous?.key ?? 0) + 1 }));
  }, []);

  const setDetailOpen = useCallback((open: boolean) => {
    setDetail((previous) => previous ? { ...previous, open } : previous);
  }, []);

  return { detail, showDetail, setDetailOpen };
}
