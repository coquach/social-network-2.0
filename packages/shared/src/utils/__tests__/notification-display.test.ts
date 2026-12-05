import { describe, expect, it } from 'vitest';
import {
  extractNotificationDetails,
  resolveNotificationDisplay,
} from '../notification-display';
import { NotificationStatus } from '../../types/enums';
import type { NotificationDTO } from '../../types/notification.types';

function makeNotif(overrides: Partial<NotificationDTO> = {}): NotificationDTO {
  return {
    _id: 'notif-1',
    userId: 'user-1',
    type: 'content_warning',
    title: 'Lưu ý quy chuẩn cộng đồng',
    message: 'Bài viết của bạn có chứa từ ngữ nhạy cảm.',
    payload: {},
    status: NotificationStatus.UNREAD,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('extractNotificationDetails', () => {
  it('returns hasExtraDetails=false when metadata has no extra fields', () => {
    const display = resolveNotificationDisplay(makeNotif());
    const details = extractNotificationDetails(display);

    expect(details).toEqual({
      extraReason: null,
      contentPreview: null,
      hasExtraDetails: false,
    });
  });

  it('ignores routing-only payload fields like targetType', () => {
    const display = resolveNotificationDisplay(
      makeNotif({
        type: 'reaction',
        message: 'Ai đó đã thả cảm xúc vào bài viết của bạn.',
        payload: { targetType: 'POST', targetId: 'post-123' },
      }),
    );
    const details = extractNotificationDetails(display);

    expect(details.hasExtraDetails).toBe(false);
  });

  it('deduplicates reason and contentPreview that match displayMessage', () => {
    const display = resolveNotificationDisplay(
      makeNotif({
        message: 'Nội dung vi phạm tiêu chuẩn cộng đồng',
        metadata: {
          reason: 'Nội dung vi phạm tiêu chuẩn cộng đồng',
          contentPreview: 'Nội dung vi phạm tiêu chuẩn cộng đồng',
        },
      }),
    );
    const details = extractNotificationDetails(display);

    expect(details).toEqual({
      extraReason: null,
      contentPreview: null,
      hasExtraDetails: false,
    });
  });

  it('deduplicates contentPreview when it matches reason (even when reason differs from displayMessage)', () => {
    const display = resolveNotificationDisplay(
      makeNotif({
        message: 'Bài viết của bạn đã bị ẩn.',
        metadata: {
          reason: 'Ngôn từ gây thù ghét',
          contentPreview: 'Ngôn từ gây thù ghét',
        },
      }),
    );
    const details = extractNotificationDetails(display);

    expect(details).toEqual({
      extraReason: 'Ngôn từ gây thù ghét',
      contentPreview: null,
      hasExtraDetails: true,
    });
  });

  it('does not duplicate payload.content when it was used as fallback displayMessage', () => {
    const display = resolveNotificationDisplay(
      makeNotif({
        message: '',
        payload: { content: 'Nội dung fallback từ payload' },
      }),
    );
    const details = extractNotificationDetails(display);

    expect(display.displayMessage).toBe('Nội dung fallback từ payload');
    expect(details).toEqual({
      extraReason: null,
      contentPreview: null,
      hasExtraDetails: false,
    });
  });

  it('ignores whitespace-only strings and non-string metadata values', () => {
    const display = resolveNotificationDisplay(
      makeNotif({
        metadata: {
          reason: '   ',
          moderationReason: 123,
          contentPreview: null,
          snippet: { nested: true },
        },
      }),
    );
    const details = extractNotificationDetails(display);

    expect(details).toEqual({
      extraReason: null,
      contentPreview: null,
      hasExtraDetails: false,
    });
  });

  it('extracts distinct extraReason and contentPreview', () => {
    const display = resolveNotificationDisplay(
      makeNotif({
        type: 'content_blocked',
        message: 'Bài viết của bạn đã bị ẩn.',
        metadata: {
          violationReason: 'Ngôn từ gây thù ghét',
          contentPreview: 'Đoạn trích nội dung bài viết gốc...',
        },
      }),
    );
    const details = extractNotificationDetails(display);

    expect(details).toEqual({
      extraReason: 'Ngôn từ gây thù ghét',
      contentPreview: 'Đoạn trích nội dung bài viết gốc...',
      hasExtraDetails: true,
    });
  });
});
