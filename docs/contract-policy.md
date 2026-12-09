# Contract điều khoản và xác nhận sử dụng Trợ lý AI

## A. Backend contract và công việc frontend

### A.1. Quy tắc sử dụng

| Loại | Phiên bản ban đầu | Thời điểm hiển thị | Phạm vi kiểm tra |
| --- | --- | --- | --- |
| `terms_of_service` | `1.0` | Sau khi có phiên Clerk, trước khi vào app | Các HTTP API yêu cầu đăng nhập, trừ hai API xác nhận |
| `privacy_policy` | `1.0` | Cùng màn hình onboarding với điều khoản sử dụng | Cùng phạm vi với điều khoản sử dụng |
| `ai_chat_disclaimer` | `1.0` | Khi lần đầu mở Trợ lý AI, trước khi tạo cuộc trò chuyện hoặc gửi tin | Gửi tin thường, hai đường SSE, tạo cuộc trò chuyện và thực thi hành động AI |

Gateway yêu cầu điều khoản app trước khi truy cập lịch sử hoặc xóa dữ liệu chatbot. Các thao tác đọc và xóa đó vẫn dùng được sau khi xác nhận điều khoản app, kể cả khi người dùng chưa xác nhận thông báo AI. API công khai và webhook đi qua cơ chế xác thực riêng của chúng. Phạm vi kiểm tra hiện tại là HTTP tại Gateway. FE chỉ khởi tạo kết nối Socket.IO sau onboarding và toàn bộ lưu lượng Trợ lý AI từ FE phải đi qua Gateway.

Backend lưu `user_id`, `policy_type`, `version` và `accepted_at` trong PostgreSQL của `user-social-service`. Mỗi bộ tài khoản, loại và phiên bản có một bản ghi. Gửi lại cùng phiên bản giữ nguyên thời điểm xác nhận đầu tiên. Tài khoản hiện hữu chưa xác nhận sẽ đi qua cùng luồng với tài khoản mới. Khi tăng phiên bản, chỉ tài liệu đã đổi cần xác nhận lại.

### A.2. API

Base path `/api/v1`. Cả hai API dùng `Authorization: Bearer <Clerk token>` và trả `Cache-Control: no-store`. Backend lấy danh tính từ phiên. Thời gian xác nhận do PostgreSQL tạo.

#### `GET /me/policy-status`

HTTP 200, với ví dụ người dùng đã xác nhận điều khoản app và chưa xác nhận thông báo AI.

```json
{
  "policies": [
    { "type": "terms_of_service", "version": "1.0", "acceptedAt": "2026-12-05T02:00:00.000Z" },
    { "type": "privacy_policy", "version": "1.0", "acceptedAt": "2026-12-05T02:00:00.000Z" },
    { "type": "ai_chat_disclaimer", "version": "1.0", "acceptedAt": null }
  ]
}
```

`acceptedAt` là thời điểm UTC định dạng ISO 8601 của đúng phiên bản trả về. Giá trị `null` yêu cầu xác nhận. Phản hồi có thể trả cả ba giá trị `null` khi tài khoản Clerk đang đồng bộ hồ sơ.

#### `POST /me/policy-acceptances`

Gửi các tài liệu người dùng vừa xác nhận. Ví dụ gửi hai tài liệu ở onboarding.

```json
{
  "policies": [
    { "type": "terms_of_service", "version": "1.0" },
    { "type": "privacy_policy", "version": "1.0" }
  ]
}
```

Ở chatbot, gửi `{"policies":[{"type":"ai_chat_disclaimer","version":"1.0"}]}`. Mỗi request gồm 1–3 mục, mỗi loại xuất hiện tối đa một lần, phiên bản là chuỗi dài 1–32 ký tự. Khi thành công, HTTP 200 trả toàn bộ trạng thái theo schema của GET. Nếu có mục sai phiên bản, toàn bộ request bị từ chối.

| HTTP | Mã hoặc trường nhận diện | Xử lý phía FE |
| --- | --- | --- |
| 400 | DTO không hợp lệ | Kiểm tra body và các loại tài liệu. |
| 401 | Phiên Clerk không hợp lệ | Làm mới phiên hoặc yêu cầu đăng nhập lại. |
| 403 | `POLICY_ACCEPTANCE_REQUIRED` | Dùng `requiredPolicies` để mở màn hình tương ứng. Ưu tiên onboarding trước chatbot. |
| 409 | `POLICY_VERSION_CHANGED` | Phản hồi có `policies` theo schema GET. Tải nội dung bản mới, bỏ lựa chọn cũ và yêu cầu thao tác đồng ý mới. |
| 409 | `POLICY_PROFILE_PENDING` | Hiển thị đang chuẩn bị tài khoản. Cho thử lại sau một khoảng ngắn với hữu hạn lần thử. |
| 503 | `POLICY_SERVICE_UNAVAILABLE` | Giữ trạng thái chờ xác nhận và cho thử lại. |

Ví dụ lỗi tại một API được bảo vệ.

```json
{
  "statusCode": 403,
  "code": "POLICY_ACCEPTANCE_REQUIRED",
  "message": "Accept the required policies to continue.",
  "requiredPolicies": [
    { "type": "ai_chat_disclaimer", "version": "1.0", "acceptedAt": null }
  ]
}
```

Các đường nhận tin là `POST /assistant/respond`, `POST /assistant/respond-stream` và `GET /assistant/messages-stream`. Lỗi xác nhận của SSE là phản hồi HTTP JSON trước khi stream mở. Với client SSE chỉ báo lỗi kết nối, gọi lại GET trạng thái để xác định tài liệu cần hiển thị. Hai đường bổ sung yêu cầu xác nhận AI là `POST /assistant/conversations/me` và `POST /assistant/actions/execute`. Các đường trong đoạn này đều có tiền tố `/api/v1`.

### A.3. Checklist frontend cho web và mobile

Dashboard quản trị hệ thống trên Web (`/admin` và các trang con) dùng xác thực Clerk và kiểm tra quyền quản trị riêng. Dashboard không gọi `GET /me/policy-status` để quyết định quyền truy cập và không hiển thị màn xác nhận điều khoản App. Cùng tài khoản đó vẫn đi qua luồng xác nhận khi truy cập app mạng xã hội trên Web hoặc Mobile, và xác nhận thông báo AI riêng khi mở Trợ lý AI.

- [ ] Sau khi Clerk có phiên, gọi GET trạng thái nếu chưa có cache của phiên, trước khi mở màn hình chính phía client và kết nối Socket.IO. Nếu thiếu tài liệu app, hiển thị tài liệu tương ứng, checkbox mặc định bỏ chọn, nút **Đồng ý và tiếp tục** và nút **Đăng xuất**.
- [ ] Lưu nội dung hiển thị theo cặp `type` và `version`. API này trả metadata. FE cung cấp nội dung từ bundle hoặc nguồn nội dung có phiên bản. Nếu chưa có bản đúng phiên bản, báo không tải được tài liệu và giữ nút đồng ý ở trạng thái vô hiệu.
- [ ] Khi mở chatbot, dùng trạng thái policy đã lưu theo phiên Clerk. Nếu thiếu xác nhận AI, hiển thị bản B.2 với nút **Tôi đã đọc và đồng ý tiếp tục** và **Quay lại**. Chờ POST thành công trước khi tạo cuộc trò chuyện, gửi tin hoặc thực thi hành động. Không tự gửi lại tin nhắn khi vừa đồng ý.
- [ ] Dùng trạng thái phản hồi của BE sau POST. Làm mới trạng thái khi đổi tài khoản, khi nhận `POLICY_ACCEPTANCE_REQUIRED` hoặc `POLICY_VERSION_CHANGED`, hoặc khi SSE không cung cấp được mã lỗi. Xóa dữ liệu trạng thái theo tài khoản khi đăng xuất. SSR prefetch trên Web dùng phiên Clerk và chạy độc lập với policy onboarding phía client.
- [ ] Cho đọc lại Điều khoản sử dụng và Chính sách quyền riêng tư ở Cài đặt. Đặt liên kết xem lại giới hạn trách nhiệm trong màn hình Trợ lý AI.
- [ ] Kiểm thử đăng ký mới, tài khoản cũ, đồng bộ Clerk chậm, đồng ý trên web rồi mở app, bỏ qua chatbot, bấm đồng ý nhiều lần, phiên bản đổi khi đang đọc và cả hai đường SSE bị chặn trước khi xác nhận.

### A.4. Triển khai

1. Áp dụng migration `0012_policy_acceptances.sql` qua Drizzle migrator của `user-social-service`.
2. Triển khai `user-social-service` với hai RPC mới trước khi triển khai Gateway. Phối hợp phát hành web và mobile có hỗ trợ onboarding vì Gateway sẽ chặn các HTTP API được bảo vệ của tài khoản chưa xác nhận.
3. Đồng bộ mỗi lần đổi phiên bản trong `CURRENT_POLICIES` với nội dung chính xác mà web và mobile có thể mở theo phiên bản. Giữ bản nội dung đã phát hành để đối chiếu với lịch sử xác nhận. Giữ FastAPI chatbot trong mạng nội bộ và chỉ cấp khóa nội bộ cho các dịch vụ được phép gọi.

## B. Nội dung dự thảo

**Đề xuất hiển thị.** Giới thiệu giới hạn của AI bằng một đoạn trong Điều khoản sử dụng. Đặt bản đầy đủ và nút xác nhận riêng ngay trước lần đầu sử dụng chatbot. Người dùng có thể dùng mạng xã hội mà chưa mở Trợ lý AI.

Các trường trong ngoặc vuông cần được nhóm điền theo cấu hình và quy trình thực tế trước khi phát hành. Việc ghi nhận đã đọc hoặc chấp nhận tài liệu trong A không triển khai cơ chế xin và rút lại đồng ý theo từng mục đích xử lý dữ liệu. Nhóm cần rà soát mục đích phân tích cảm xúc, căn cứ xử lý và cách thực hiện quyền của chủ thể dữ liệu trước khi mở cho người dùng thực tế. [Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15](https://congbao.chinhphu.vn/tai-ve-van-ban-so-91-2025-qh15-45578-57730?format=pdf)

### B.1. Điều khoản App

#### Điều khoản sử dụng · `terms_of_service` · 1.0

**Ngày hiệu lực** [ngày/tháng/năm]  
**Đơn vị vận hành** [tên nhóm hoặc đơn vị]  
**Kênh hỗ trợ** [email hoặc đường dẫn hỗ trợ]

1. **Phạm vi dịch vụ.** [Tên ứng dụng] là mạng xã hội cho phép bạn tạo hồ sơ, chia sẻ bài viết, tương tác với cộng đồng, nhắn tin và sử dụng các tính năng theo dõi xu hướng cảm xúc và hỗ trợ tinh thần.
2. **Tài khoản.** Bạn chịu trách nhiệm bảo vệ thông tin đăng nhập và thông báo cho chúng tôi qua kênh hỗ trợ nếu nghi ngờ tài khoản bị sử dụng trái phép.
3. **Nội dung và ứng xử.** Chỉ chia sẻ nội dung bạn có quyền sử dụng. Tôn trọng quyền riêng tư và quyền sở hữu trí tuệ của người khác. Không đăng thông tin cá nhân của người khác khi chưa được phép, quấy rối, đe dọa, giả mạo, gửi thư rác hoặc phát tán nội dung vi phạm pháp luật. Bạn giữ các quyền của mình đối với nội dung đã đăng và cho phép ứng dụng lưu trữ, xử lý và hiển thị nội dung trong phạm vi cần thiết để vận hành tính năng và theo đối tượng bạn chọn.
4. **Báo cáo và kiểm duyệt.** Bạn có thể báo cáo nội dung hoặc tài khoản vi phạm qua chức năng báo cáo. Chúng tôi có thể hạn chế hiển thị, gỡ nội dung hoặc hạn chế tài khoản tùy mức độ. Bạn có thể liên hệ kênh hỗ trợ để yêu cầu xem xét.
5. **Tính năng AI.** Nhật ký cảm xúc, gợi ý nội dung và Trợ lý AI phục vụ chăm sóc tinh thần thường ngày. Kết quả AI có thể sai hoặc thiếu ngữ cảnh. Trợ lý AI không thay thế chẩn đoán, điều trị hoặc hỗ trợ khẩn cấp. Khi mở Trợ lý AI lần đầu, bạn sẽ được đọc và xác nhận thông báo riêng.
6. **Quyền riêng tư và cập nhật.** Xem Chính sách quyền riêng tư để biết cách ứng dụng xử lý dữ liệu. Khi có thay đổi cần xác nhận lại, chúng tôi sẽ hiển thị tài liệu mới trước khi bạn tiếp tục sử dụng phần liên quan. Các quyền của bạn theo pháp luật vẫn được áp dụng.

#### Chính sách quyền riêng tư · `privacy_policy` · 1.0

**Ngày hiệu lực** [ngày/tháng/năm]  
**Đơn vị và kênh tiếp nhận yêu cầu về dữ liệu** [tên và thông tin liên hệ]

1. **Dữ liệu và mục đích sử dụng.** Chúng tôi xử lý dữ liệu tài khoản và hồ sơ để đăng nhập và quản lý tài khoản. Nội dung bạn đăng, tương tác và tin nhắn được xử lý để cung cấp tính năng bạn sử dụng. Dữ liệu kỹ thuật và nhật ký vận hành được dùng để duy trì, bảo vệ và khắc phục sự cố dịch vụ.
2. **Phân tích cảm xúc.** Văn bản và hình ảnh trong bài viết, bình luận bạn chủ động chia sẻ ở chế độ công khai hoặc bán công khai được dùng để ước lượng xu hướng cảm xúc và xây dựng nhật ký cảm xúc cá nhân (EMA). Kết quả là ước lượng từ nội dung tương tác. Hồ sơ và nhật ký cảm xúc không hiển thị công khai cho người dùng khác. Tin nhắn riêng 1–1 và nội dung trò chuyện với Trợ lý AI không được đưa vào hồ sơ EMA.
3. **Trợ lý AI.** Khi bạn gửi tin, hệ thống xử lý nội dung và ngữ cảnh cần thiết để trả lời. Trợ lý có thể tham chiếu ngữ cảnh cảm xúc liên quan khi tính năng được bật. Lịch sử chat AI được quản lý riêng và bạn có thể xóa trong giao diện Trợ lý AI. Chi tiết giới hạn sử dụng nằm trong thông báo ở lần đầu mở tính năng.
4. **Đơn vị nhận dữ liệu và thời hạn lưu.** Cấu hình triển khai của Sentimeta sử dụng Clerk để xác thực và quản lý phiên đăng nhập, Cloudinary để lưu và phân phối ảnh hoặc video bạn tải lên, Stream để thực hiện cuộc gọi thoại hoặc video, và Firebase Cloud Messaging để gửi thông báo đẩy bằng mã thiết bị và dữ liệu thông báo.

   Bản Web được triển khai trên Vercel để phục vụ yêu cầu truy cập. Neon và MongoDB Atlas được dùng để lưu dữ liệu phục vụ các tính năng như hồ sơ, nội dung, tin nhắn và kết quả phân tích cảm xúc. Khi dùng Trợ lý AI, nội dung tin nhắn và ngữ cảnh cần thiết có thể được gửi đến Groq để tạo phản hồi. Dữ liệu có thể được xử lý ngoài Việt Nam tùy theo hạ tầng của từng nhà cung cấp.

   Hội thoại với Trợ lý AI không có tin nhắn mới trong 90 ngày được đưa vào đợt dọn dẹp định kỳ. Bạn có thể xóa từng hội thoại hoặc toàn bộ lịch sử AI ngay trong ứng dụng. Thao tác xóa toàn bộ lịch sử xóa tin nhắn và hội thoại AI khỏi kho dữ liệu đang phục vụ ứng dụng. Nếu cần biết thời hạn lưu hoặc cách yêu cầu xóa hồ sơ, nội dung, kết quả cảm xúc, nhật ký vận hành hay dữ liệu trong bản sao lưu, bạn có thể liên hệ theo mục 5.

5. **Yêu cầu về dữ liệu cá nhân.** Bạn có thể gửi yêu cầu truy cập, chỉnh sửa, xóa hoặc hạn chế xử lý dữ liệu, phản đối xử lý hoặc rút lại sự đồng ý khi áp dụng qua email huylepro0804@gmail.com. Hãy ghi rõ yêu cầu, email liên kết với tài khoản Sentimeta và dữ liệu liên quan. Khi cần xác minh, chúng tôi sẽ liên hệ lại qua email trước khi xử lý và phản hồi kết quả. Vui lòng tránh gửi mật khẩu hoặc mã xác minh trong email.

### B.2. Thông báo giới hạn trách nhiệm của Trợ lý AI · `ai_chat_disclaimer` · 1.0

**Trước khi bắt đầu trò chuyện**

Trợ lý AI giúp bạn chia sẻ cảm xúc và tìm gợi ý chăm sóc tinh thần trong cuộc sống hằng ngày. Phản hồi có thể sai hoặc bỏ sót thông tin quan trọng. Hãy dùng phản hồi như nguồn tham khảo. Trợ lý AI không chẩn đoán, chỉ định điều trị, kê đơn hay thay thế tư vấn từ người có chuyên môn.

Nếu bạn hoặc người khác đang gặp nguy hiểm tức thời, hãy liên hệ dịch vụ khẩn cấp tại nơi bạn ở hoặc đến cơ sở y tế gần nhất. Trợ lý có thể hiển thị nguồn hỗ trợ khi nhận thấy dấu hiệu khủng hoảng. Hệ thống có thể bỏ sót dấu hiệu và không thể trực tiếp điều động hỗ trợ khẩn cấp cho bạn.

Tin nhắn được xử lý để trả lời và duy trì lịch sử hội thoại. Nội dung trò chuyện với Trợ lý AI không được đưa vào hồ sơ cảm xúc EMA. Bạn có thể xóa lịch sử trong Trợ lý AI và xem cách dữ liệu được xử lý trong Chính sách quyền riêng tư. Hãy tránh đưa vào tin nhắn mật khẩu, giấy tờ định danh hoặc thông tin nhạy cảm không cần thiết của bạn hay của người khác.

**Xác nhận** Tôi đã đọc và hiểu phạm vi, các giới hạn của Trợ lý AI và đồng ý tiếp tục sử dụng tính năng này.

**Nút** Tôi đã đọc và đồng ý tiếp tục · Quay lại
