export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  content_blocked: 'Nội dung bị ẩn',
  resolve_content: 'Kết quả xử lý nội dung',
  content_warning: 'Lưu ý quy chuẩn cộng đồng',
  content_support: 'Hỗ trợ sức khỏe tinh thần',
  proactive_intervention: 'Sentimeta quan tâm đến bạn',
  friendship_request: 'Lời mời kết bạn',
  friendship_accept: 'Chấp nhận kết bạn',
  friend: 'Bạn bè',
  follow: 'Theo dõi',
  comment: 'Bình luận',
  reply_comment: 'Phản hồi bình luận',
  reaction: 'Cảm xúc',
  share: 'Chia sẻ',
  group_noti: 'Thông báo nhóm',
  group_invite: 'Lời mời tham gia nhóm',
  join_request_approved: 'Yêu cầu tham gia được chấp thuận',
  base_noti: 'Thông báo hệ thống',
};

export const getNotificationTypeLabel = (type: string) => {
  const key = type?.toLowerCase?.() ?? '';
  return NOTIFICATION_TYPE_LABELS[key] ?? 'Thông báo mới';
};
