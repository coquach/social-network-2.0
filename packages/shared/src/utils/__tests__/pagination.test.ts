import { describe, expect, it } from 'vitest';
import { getSafeNextCursor } from '../pagination';

describe('getSafeNextCursor', () => {
  it('returns nextCursor when page has items and cursor is new', () => {
    const page1 = { data: [{ id: '1' }], nextCursor: 'c1', hasNextPage: true };
    const page2 = { data: [{ id: '2' }], nextCursor: 'c2', hasNextPage: true };
    expect(getSafeNextCursor(page2, [page1, page2])).toBe('c2');
  });

  it('returns undefined when hasNextPage is false', () => {
    const page = { data: [{ id: '1' }], nextCursor: 'c1', hasNextPage: false };
    expect(getSafeNextCursor(page, [page])).toBeUndefined();
  });

  it('returns undefined when page data is empty', () => {
    const page = { data: [], nextCursor: 'c1', hasNextPage: true };
    expect(getSafeNextCursor(page, [page])).toBeUndefined();
  });

  it('returns undefined when backend repeats a previously seen nextCursor', () => {
    const page1 = { data: [{ id: '1' }], nextCursor: 'c1', hasNextPage: true };
    const page2 = { data: [{ id: '1' }], nextCursor: 'c1', hasNextPage: true };
    expect(getSafeNextCursor(page2, [page1, page2])).toBeUndefined();
  });
});
