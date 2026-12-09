import { describe, expect, it } from 'vitest';
import { groupAssistantThreadsByTime } from '../assistant-threads';
import { useAssistantStore } from '../../store/useAssistantStore';
import type { AssistantConversationDTO } from '../../types/chatbot.types';

const makeThread = (
  id: string,
  isoDate: string,
): AssistantConversationDTO => ({
  id,
  userId: 'user-1',
  title: `Thread ${id}`,
  createdAt: isoDate,
  updatedAt: isoDate,
  lastMessageAt: isoDate,
});

describe('groupAssistantThreadsByTime', () => {
  it('groups threads into today, last 7 days, and older buckets', () => {
    const now = new Date('2026-11-28T10:00:00.000Z');
    const threads = [
      makeThread('t-today', '2026-11-28T08:30:00.000Z'),
      makeThread('t-week', '2026-11-24T12:00:00.000Z'),
      makeThread('t-old', '2026-11-10T09:00:00.000Z'),
    ];

    const groups = groupAssistantThreadsByTime(threads, now);
    expect(groups.map((g) => g.key)).toEqual(['today', 'last7Days', 'older']);
    expect(groups[0].label).toBe('Hôm nay');
    expect(groups[0].items.map((t) => t.id)).toEqual(['t-today']);
    expect(groups[1].label).toBe('7 ngày qua');
    expect(groups[1].items.map((t) => t.id)).toEqual(['t-week']);
    expect(groups[2].label).toBe('Trước đó');
    expect(groups[2].items.map((t) => t.id)).toEqual(['t-old']);
  });

  it('omits empty buckets and handles invalid timestamps safely', () => {
    const now = new Date('2026-11-28T10:00:00.000Z');
    const threads = [makeThread('t-bad', 'invalid-date')];

    const groups = groupAssistantThreadsByTime(threads, now);
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe('older');
  });
});

describe('useAssistantStore activeThreadId synchronization', () => {
  it('updates activeThreadId and supports starting a new draft thread', () => {
    useAssistantStore.getState().setActiveThreadId('thread-42');
    expect(useAssistantStore.getState().activeThreadId).toBe('thread-42');

    useAssistantStore.getState().startNewThread();
    expect(useAssistantStore.getState().activeThreadId).toBe('new');

    useAssistantStore.getState().setActiveThreadId(null);
    expect(useAssistantStore.getState().activeThreadId).toBeNull();
  });
});
