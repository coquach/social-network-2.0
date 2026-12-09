import type { AssistantConversationDTO } from '../types/chatbot.types';

export interface AssistantQuickPrompt {
  emoji: string;
  text: string;
}

export const ASSISTANT_QUICK_PROMPTS: AssistantQuickPrompt[] = [
  { emoji: '🌿', text: 'Hôm nay tôi cảm thấy hơi áp lực công việc...' },
  { emoji: '💤', text: 'Gợi ý cho tôi các cách cải thiện giấc ngủ sâu' },
  { emoji: '🫁', text: 'Hướng dẫn bài tập hít thở thư giãn 4-7-8' },
  { emoji: '🎯', text: 'Làm thế nào để duy trì thói quen tích cực mỗi ngày?' },
];

export const ASSISTANT_PROACTIVE_QUICK_PROMPTS: AssistantQuickPrompt[] = [
  { emoji: '🌿', text: 'Chia sẻ thêm với mình' },
  { emoji: '🧘', text: 'Gợi ý cho mình các bài tập thư giãn nhẹ nhàng' },
  { emoji: '💬', text: 'Mình đang cảm thấy hơi quá tải, cần lời khuyên' },
];

export type AssistantThreadTimeGroupKey = 'today' | 'last7Days' | 'older';

export interface AssistantThreadTimeGroup {
  key: AssistantThreadTimeGroupKey;
  label: string;
  items: AssistantConversationDTO[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Groups Assistant Threads into "Hôm nay", "7 ngày qua", and "Trước đó" buckets.
 * Preserves the input order within each bucket and omits empty buckets.
 */
export function groupAssistantThreadsByTime(
  threads: AssistantConversationDTO[],
  now: Date = new Date(),
): AssistantThreadTimeGroup[] {
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfLast7Days = startOfToday - 6 * MS_PER_DAY;

  const today: AssistantConversationDTO[] = [];
  const last7Days: AssistantConversationDTO[] = [];
  const older: AssistantConversationDTO[] = [];

  for (const thread of threads) {
    const rawDate = thread.lastMessageAt || thread.updatedAt || thread.createdAt;
    const timestamp = Date.parse(rawDate);

    if (!Number.isFinite(timestamp)) {
      older.push(thread);
      continue;
    }

    if (timestamp >= startOfToday) {
      today.push(thread);
    } else if (timestamp >= startOfLast7Days) {
      last7Days.push(thread);
    } else {
      older.push(thread);
    }
  }

  const groups: AssistantThreadTimeGroup[] = [];
  if (today.length > 0) {
    groups.push({ key: 'today', label: 'Hôm nay', items: today });
  }
  if (last7Days.length > 0) {
    groups.push({ key: 'last7Days', label: '7 ngày qua', items: last7Days });
  }
  if (older.length > 0) {
    groups.push({ key: 'older', label: 'Trước đó', items: older });
  }

  return groups;
}
