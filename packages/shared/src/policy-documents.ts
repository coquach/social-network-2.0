import type { PolicyType } from './api/policy-contract';

// Versioned copies of section B in docs/contract-policy.md. Keep released copies when adding versions.
const policyDocuments = [
  {
    title: 'Điều khoản sử dụng',
    type: 'terms_of_service',
    version: '1.0',
    paragraphs: [
      'Ngày hiệu lực: 05/12/2026',
      'Đơn vị vận hành: Sentimeta',
      'Kênh hỗ trợ: huylepro0804@gmail.com',
      '1. Phạm vi dịch vụ. [Sentimeta] là mạng xã hội cho phép bạn tạo hồ sơ, chia sẻ bài viết, tương tác với cộng đồng, nhắn tin và sử dụng các tính năng theo dõi xu hướng cảm xúc và hỗ trợ tinh thần.',
      '2. Tài khoản. Bạn chịu trách nhiệm bảo vệ thông tin đăng nhập và thông báo cho chúng tôi qua kênh hỗ trợ nếu nghi ngờ tài khoản bị sử dụng trái phép.',
      '3. Nội dung và ứng xử. Chỉ chia sẻ nội dung bạn có quyền sử dụng. Tôn trọng quyền riêng tư và quyền sở hữu trí tuệ của người khác. Không đăng thông tin cá nhân của người khác khi chưa được phép, quấy rối, đe dọa, giả mạo, gửi thư rác hoặc phát tán nội dung vi phạm pháp luật. Bạn giữ các quyền của mình đối với nội dung đã đăng và cho phép ứng dụng lưu trữ, xử lý và hiển thị nội dung trong phạm vi cần thiết để vận hành tính năng và theo đối tượng bạn chọn.',
      '4. Báo cáo và kiểm duyệt. Bạn có thể báo cáo nội dung hoặc tài khoản vi phạm qua chức năng báo cáo. Chúng tôi có thể hạn chế hiển thị, gỡ nội dung hoặc hạn chế tài khoản tùy mức độ. Bạn có thể liên hệ kênh hỗ trợ để yêu cầu xem xét.',
      '5. Tính năng AI. Nhật ký cảm xúc, gợi ý nội dung và Trợ lý AI phục vụ chăm sóc tinh thần thường ngày. Kết quả AI có thể sai hoặc thiếu ngữ cảnh. Trợ lý AI không thay thế chẩn đoán, điều trị hoặc hỗ trợ khẩn cấp. Khi mở Trợ lý AI lần đầu, bạn sẽ được đọc và xác nhận thông báo riêng.',
      '6. Quyền riêng tư và cập nhật. Xem Chính sách quyền riêng tư để biết cách ứng dụng xử lý dữ liệu. Khi có thay đổi cần xác nhận lại, chúng tôi sẽ hiển thị tài liệu mới trước khi bạn tiếp tục sử dụng phần liên quan. Các quyền của bạn theo pháp luật vẫn được áp dụng.',
    ],
  },
  {
    title: 'Chính sách quyền riêng tư',
    type: 'privacy_policy',
    version: '1.0',
    paragraphs: [
      'Ngày hiệu lực 05/12/2026',
      'Đơn vị và kênh tiếp nhận yêu cầu về dữ liệu: Sentimeta',
      '1. Dữ liệu và mục đích sử dụng. Chúng tôi xử lý dữ liệu tài khoản và hồ sơ để đăng nhập và quản lý tài khoản. Nội dung bạn đăng, tương tác và tin nhắn được xử lý để cung cấp tính năng bạn sử dụng. Dữ liệu kỹ thuật và nhật ký vận hành được dùng để duy trì, bảo vệ và khắc phục sự cố dịch vụ.',
      '2. Phân tích cảm xúc. Văn bản và hình ảnh trong bài viết, bình luận bạn chủ động chia sẻ ở chế độ công khai hoặc bán công khai được dùng để ước lượng xu hướng cảm xúc và xây dựng nhật ký cảm xúc cá nhân (EMA). Kết quả là ước lượng từ nội dung tương tác. Hồ sơ và nhật ký cảm xúc không hiển thị công khai cho người dùng khác. Tin nhắn riêng 1–1 và nội dung trò chuyện với Trợ lý AI không được đưa vào hồ sơ EMA.',
      '3. Trợ lý AI. Khi bạn gửi tin, hệ thống xử lý nội dung và ngữ cảnh cần thiết để trả lời. Trợ lý có thể tham chiếu ngữ cảnh cảm xúc liên quan khi tính năng được bật. Lịch sử chat AI được quản lý riêng và bạn có thể xóa trong giao diện Trợ lý AI. Chi tiết giới hạn sử dụng nằm trong thông báo ở lần đầu mở tính năng.',
      '4. Đơn vị nhận dữ liệu và thời hạn lưu. Cấu hình triển khai của Sentimeta sử dụng Clerk để xác thực và quản lý phiên đăng nhập, Cloudinary để lưu và phân phối ảnh hoặc video bạn tải lên, Stream để thực hiện cuộc gọi thoại hoặc video, và Firebase Cloud Messaging để gửi thông báo đẩy bằng mã thiết bị và dữ liệu thông báo.',
      'Bản Web được triển khai trên Vercel để phục vụ yêu cầu truy cập. Neon và MongoDB Atlas được dùng để lưu dữ liệu phục vụ các tính năng như hồ sơ, nội dung, tin nhắn và kết quả phân tích cảm xúc. Khi dùng Trợ lý AI, nội dung tin nhắn và ngữ cảnh cần thiết có thể được gửi đến Groq để tạo phản hồi. Dữ liệu có thể được xử lý ngoài Việt Nam tùy theo hạ tầng của từng nhà cung cấp.',
      'Hội thoại với Trợ lý AI không có tin nhắn mới trong 90 ngày được đưa vào đợt dọn dẹp định kỳ. Bạn có thể xóa từng hội thoại hoặc toàn bộ lịch sử AI ngay trong ứng dụng. Thao tác xóa toàn bộ lịch sử xóa tin nhắn và hội thoại AI khỏi kho dữ liệu đang phục vụ ứng dụng. Nếu cần biết thời hạn lưu hoặc cách yêu cầu xóa hồ sơ, nội dung, kết quả cảm xúc, nhật ký vận hành hay dữ liệu trong bản sao lưu, bạn có thể liên hệ theo mục 5.',
      '5. Yêu cầu về dữ liệu cá nhân. Bạn có thể gửi yêu cầu truy cập, chỉnh sửa, xóa hoặc hạn chế xử lý dữ liệu, phản đối xử lý hoặc rút lại sự đồng ý khi áp dụng qua email huylepro0804@gmail.com. Hãy ghi rõ yêu cầu, email liên kết với tài khoản Sentimeta và dữ liệu liên quan. Khi cần xác minh, chúng tôi sẽ liên hệ lại qua email trước khi xử lý và phản hồi kết quả. Vui lòng tránh gửi mật khẩu hoặc mã xác minh trong email.',
    ],
  },
  {
    title: 'Thông báo giới hạn trách nhiệm của Trợ lý AI',
    type: 'ai_chat_disclaimer',
    version: '1.0',
    paragraphs: [
      'Trước khi bắt đầu trò chuyện',
      'Trợ lý AI giúp bạn chia sẻ cảm xúc và tìm gợi ý chăm sóc tinh thần trong cuộc sống hằng ngày. Phản hồi có thể sai hoặc bỏ sót thông tin quan trọng. Hãy dùng phản hồi như nguồn tham khảo. Trợ lý AI không chẩn đoán, chỉ định điều trị, kê đơn hay thay thế tư vấn từ người có chuyên môn.',
      'Nếu bạn hoặc người khác đang gặp nguy hiểm tức thời, hãy liên hệ dịch vụ khẩn cấp tại nơi bạn ở hoặc đến cơ sở y tế gần nhất. Trợ lý có thể hiển thị nguồn hỗ trợ khi nhận thấy dấu hiệu khủng hoảng. Hệ thống có thể bỏ sót dấu hiệu và không thể trực tiếp điều động hỗ trợ khẩn cấp cho bạn.',
      'Tin nhắn được xử lý để trả lời và duy trì lịch sử hội thoại. Nội dung trò chuyện với Trợ lý AI không được đưa vào hồ sơ cảm xúc EMA. Bạn có thể xóa lịch sử trong Trợ lý AI và xem cách dữ liệu được xử lý trong Chính sách quyền riêng tư. Hãy tránh đưa vào tin nhắn mật khẩu, giấy tờ định danh hoặc thông tin nhạy cảm không cần thiết của bạn hay của người khác.',
      'Xác nhận Tôi đã đọc và hiểu phạm vi, các giới hạn của Trợ lý AI và đồng ý tiếp tục sử dụng tính năng này.',
    ],
  },
] satisfies Array<{
  type: PolicyType;
  version: string;
  title: string;
  paragraphs: string[];
}>;

export function getPolicyDocument(type: PolicyType, version: string) {
  return policyDocuments.find(
    (document) => document.type === type && document.version === version,
  );
}

export function getCurrentPolicyVersions() {
  return policyDocuments.map(({ type, version }) => ({ type, version }));
}

const aiSectionHeadings = [
  'Tính chất tham khảo',
  'Tình huống khẩn cấp',
  'Tin nhắn và lịch sử hội thoại',
];

export function getPolicyReadingLayout(
  document: NonNullable<ReturnType<typeof getPolicyDocument>>,
) {
  const metadata: { label: string; value: string }[] = [];
  const sections = document.paragraphs.flatMap<{
    heading?: string;
    text: string;
    urgent?: boolean;
    intro?: boolean;
  }>((paragraph, index) => {
    if (document.type === 'ai_chat_disclaimer' && document.version === '1.0') {
      return [
        {
          heading: aiSectionHeadings[index - 1],
          text: paragraph,
          urgent: index === 2,
          intro: index === 0,
        },
      ];
    }

    const section = paragraph.match(/^(\d+\. [^.]+\.) ([\s\S]+)$/);
    if (section) return [{ heading: section[1], text: section[2] }];

    const field = paragraph.match(/^([^\[]+) (\[[^\]]+\])$/);
    if (field) {
      metadata.push({ label: field[1], value: field[2] });
      return [];
    }
    return [{ text: paragraph }];
  });

  return { metadata, sections };
}
