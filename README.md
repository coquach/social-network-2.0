# Sentimeta — Cross-Platform Social Network (`social-network-2.0`)

> **Backend Repository:** `SE121-microservices` (NestJS microservices, sibling repository)

## System Overview
Sentimeta is a modern cross-platform social networking ecosystem deeply integrated with Artificial Intelligence (AI) technologies including Emotion Intelligence, Mental Health RAG Chatbots, and Personalized Recommendation Engines. The frontend architecture is organized as a Turborepo monorepo delivering parity across Web (Next.js 15 App Router) and Mobile (Expo SDK 55 React Native) through a shared business and data layer (`@repo/shared`).

```mermaid
flowchart LR
  subgraph Clients
    W["Web App - Next.js\napps/web"]
    N["Native App - Expo\napps/native"]
  end

  subgraph SharedMonorepo
    S["@repo/shared\nAPI, Hooks, Schemas, Store, Types"]
    U["@repo/ui\nShared UI Primitives"]
    T["@repo/typescript-config\nCompiler Options"]
  end

  B[("Backend APIs\nSE121-microservices")]
  WS[("WebSocket Gateway")]
  Auth[("Clerk")]
  CDN[("Cloudinary")]
  Push[("Firebase / Push Services")]

  W --> S
  W --> U
  W --> T
  N --> S
  N --> U
  N --> T

  S --> B
  S --> WS
  W --> Auth
  N --> Auth
  W --> CDN
  N --> CDN
  W --> Push
```

## Local Interface & Invariants
- `vitest.workspace.ts`: Root test workspace configuring Vitest test runners across packages and apps.

## Subdirectories & System Boundaries
- [apps](./apps/README.md) - Client applications delivering web and native user experiences.
  - [web](./apps/web/README.md): Next.js 15 App Router web client with Clerk auth, TanStack Query, and Tailwind CSS v4.
  - [native](./apps/native/README.md): Expo SDK 55 cross-platform mobile client with Uniwind and HeroUI Native.
- [packages](./packages/README.md) - Reusable monorepo libraries and toolchains.
  - [shared](./packages/shared/README.md): Domain types, Zod schemas, API services, Zustand stores, and React Query hooks.
  - [ui](./packages/ui/README.md): Cross-platform UI primitives and style bindings.
  - [typescript-config](./packages/typescript-config/README.md): Shared TypeScript compiler options (`base.json`, `nextjs.json`, `react-native-library.json`).

## Global Invariants
- All client interactions with backend microservices must import DTO schemas and API clients from [shared](./packages/shared/README.md).
- Cross-platform UI components must use React Native primitives to preserve web and mobile layout parity.
- Authentication tokens must be managed through Clerk session interceptors before forwarding requests to the Backend API Gateway.
- Monorepo compilation and caching are governed by Turborepo (`turbo.json`).

## Global Side Effects
- Communicates over HTTP and WebSocket protocols with the `SE121-microservices` backend API Gateway (`:4000`).
- Direct media asset uploads to Cloudinary storage buckets.
- Browser and native push notification token registration with Firebase Cloud Messaging (FCM).

## System Verification
- Run: `npm run typecheck`
- Run: `npm run lint`
- Run: `npm test`

---

## ✨ Key Features

- **🤖 AI-Powered Features:**
  - **Emotion Intelligence:** Automated emotion sentiment analysis from user content and interaction history.
  - **Smart Chatbot:** Context-aware RAG virtual assistant directly integrated into real-time chat.
  - **Recommendation Engine:** Personalized content, friend, and community group suggestions based on user affinity.
- **📱 Cross-Platform Support:** 
  - **Web App:** Built with Next.js 15 (App Router), React 19, and Tailwind CSS v4.
  - **Native App:** Smooth mobile experience powered by Expo SDK 55, React Native, Uniwind, and HeroUI Native.
- **⚡ Realtime & Social:**
  - Realtime WebSocket messaging (1-on-1 and group chats).
  - Community groups management, friendships, and notification feeds.
- **🏗 Monorepo Architecture:** Maximum business logic reuse (API clients, Zod schemas, Zustand stores, React Query hooks) through `@repo/shared`.

---

## 📱 Hướng dẫn Cài đặt & Sử dụng (End-User & Demo Guide)

> **Lưu ý dành cho Ban Giám Khảo / Người dùng cuối:** Hệ thống đã được triển khai trực tuyến (Web trên Vercel, Backend trên Azure) và đóng gói sẵn file cài đặt Android (`.apk`). Bạn có thể trải nghiệm trực tiếp mà không cần cài đặt môi trường lập trình.

### 1. Truy cập & Tải ứng dụng

| Nền tảng | Liên kết | Ghi chú |
|---|---|---|
| 🌐 **Web App (Vercel)** | [Sentimeta-web](https://sentimeta.vercel.app) | Khuyến nghị dùng trình duyệt Chrome / Edge / Safari |
| 📱 **Android App (APK)** | [Sentimeta-v1.0.0](https://github.com/coquach/social-network-2.0/releases/tag/v1.0.0) | Yêu cầu Android 7.0+ |

### 2. Tài khoản dùng thử (Demo Accounts)

Bạn có thể đăng ký tài khoản mới trực tiếp bằng Email/Google qua Clerk, hoặc sử dụng tài khoản mẫu dưới đây để trải nghiệm nhanh (nhắn tin, kết bạn, tương tác nhóm):

* **Tài khoản 1:**
  * Email: `demo.user001@example.com`
  * Mật khẩu: `DemoUser!2026001`
* **Tài khoản 2 (dùng để test chat / kết bạn):**
  * Email: `demo.user002@example.com`
  * Mật khẩu: `DemoUser!2026002`

### 3. Hướng dẫn cài đặt Mobile App (Android APK)

1. Truy cập trang **Releases** của repository tại: [Sentimeta-v1.0.0](https://github.com/coquach/social-network-2.0/releases/tag/v1.0.0).
2. Tải về tệp `.apk` trong mục **Assets** của bản phát hành.
3. Mở tệp `.apk` vừa tải trên thiết bị Android (hoặc trình giả lập Android).
4. Nếu hệ thống yêu cầu cấp quyền, chọn **Cài đặt (Settings)** → bật **Cho phép từ nguồn này (Allow from this source / Install unknown apps)**.
5. Nhấn **Cài đặt (Install)** và mở ứng dụng **Sentimeta** sau khi hoàn tất.

### 4. Hướng dẫn sử dụng các tính năng chính

1. **Đăng nhập, Đăng ký & Onboarding:**
   * Mở Web App hoặc Mobile App, chọn **Đăng nhập / Đăng ký** để đăng nhập qua Clerk (hỗ trợ Email/Mật khẩu hoặc Google, có luồng **Quên mật khẩu**).
   * Với tài khoản mới, hoàn tất bước xác nhận chính sách (**Policy Onboarding**) và màn hình chào mừng (**Welcome**) để vào giao diện chính.
2. **Bảng tin & Tương tác bài viết (News Feed):**
   * Tại tab **Newfeeds**, lướt xem các bài viết được gợi ý theo mức độ quan tâm (Recommendation Engine).
   * Nhấn nút tạo bài viết để đăng nội dung văn bản hoặc hình ảnh; nhấn vào từng bài viết để xem chi tiết, bình luận và tương tác (Khi đăng bài/bình luận ở chế độ công khai hệ thống AI sẽ thực hiện kiểm duyệt và phân tích cảm xúc bất đồng bộ).
3. **Phân tích cảm xúc AI (Emotion Intelligence & Sentiment):**
   * Truy cập mục **Sentiment** để theo dõi kết quả phân tích sắc thái cảm xúc tự động dựa trên nội dung bài viết và lịch sử tương tác.
   * Xem lại lịch sử phân tích (**Sentiment History**) và chi tiết phân tích cho từng mục tiêu (**Sentiment Analysis**).
4. **Nhắn tin Realtime, Gọi Video & AI Chatbot (Chat & Call):**
   * Mở mục **Chat** để nhắn tin thời gian thực (WebSocket) 1-1 hoặc theo nhóm với người dùng khác.
   * Trò chuyện trực tiếp với **AI Chatbot (RAG)** tích hợp sẵn trong giao diện chat để được tư vấn và giải đáp theo ngữ cảnh.
   * Nhấn biểu tượng gọi trong cuộc trò chuyện để thực hiện **gọi video trực tuyến** (Stream Video).
5. **Nhóm cộng đồng & Quản trị nhóm (Groups):**
   * Tại mục **Groups**, tìm kiếm và gửi yêu cầu tham gia nhóm hoặc tạo nhóm mới (**Create Group**).
   * Nếu là quản trị viên nhóm (**Admin**), có thể duyệt yêu cầu tham gia (**Join Requests**), kiểm duyệt bài viết (**Post Moderation**), phân quyền thành viên (**Members & Roles**) và theo dõi nhật ký hoạt động (**Logs**).
6. **Tìm kiếm, Kết bạn, Thông báo & Cài đặt:**
   * Dùng **Search** để tìm người dùng, bài viết hoặc nhóm; quản lý danh sách và lời mời kết bạn tại **Friends**.
   * Theo dõi cập nhật mới tại **Notifications**; tuỳ chỉnh quyền riêng tư, thông báo và xem lịch sử hoạt động/kiểm duyệt tại **Profile → Settings**.

---

## 🚀 Quick Start (For Developers)

### 1. Start the Backend
Ensure the `SE121-microservices` backend services and API Gateway (`:4000`) are running before starting the frontend clients.

### 2. Start the Frontend

```bash
git clone https://github.com/coquach/social-network-2.0.git
cd social-network-2.0

# Install dependencies
npm ci

# Set up environment files
cp apps/web/.env.example apps/web/.env
cp apps/native/.env.example apps/native/.env
```

*Populate Clerk, Stream, Firebase, Cloudinary, and API credentials in the generated `.env` files.*

```bash
# Start all workspaces (Web & Native) in parallel
npm run dev

# Or start individual workspaces independently:
npm run dev --workspace web
npm run dev --workspace sentimeta-native
```

**Commands for Native Platform:**
```bash
npm run android --workspace sentimeta-native
npm run ios --workspace sentimeta-native
```

---

## 🔐 Environment Variables

### 1. Web (`apps/web/.env`)

| Category | Environment Variables |
|---|---|
| **Clerk Auth** | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` |
| **Clerk Routes** | `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL`, `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` |
| **Backend & WS** | `NEXT_PUBLIC_BACKEND_API_URL`, `NEXT_PUBLIC_WS_URL` |
| **Cloudinary** | `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` |
| **Stream Video** | `NEXT_PUBLIC_STREAM_API_KEY` |
| **Firebase Push** | `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_VAPID_KEY` |

### 2. Native (`apps/native/.env`)

| Category | Environment Variables |
|---|---|
| **Clerk Auth** | `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` |
| **Backend & WS** | `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL` |
| **Stream Video** | `EXPO_PUBLIC_STREAM_API_KEY` |

---

## 📜 Workspace Scripts

Run from the repository root (`social-network-2.0/`):

| Command | Description |
|---|---|
| `npm run dev` | Launch all monorepo apps in development mode with Turborepo |
| `npm run lint` | Run ESLint across all workspaces |
| `npm run typecheck` | Run TypeScript type checks across all workspaces |
| `npm run test` | Run Vitest unit and integration tests |
| `npm run build` | Execute production builds across Turborepo dependency graph |
| `npm run ci` | Run lint, typecheck, and build sequence |
| `npm run format` | Run Prettier code formatting |

---

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](./LICENSE) file for details.

---

## 📄 Official Documentation References

- **Next.js (Web Framework):** [https://nextjs.org/docs](https://nextjs.org/docs)
- **Expo (Mobile Framework):** [https://docs.expo.dev](https://docs.expo.dev)
- **Clerk (Authentication):** [https://clerk.com/docs](https://clerk.com/docs)
- **Turborepo (Monorepo Build System):** [https://turbo.build/repo/docs](https://turbo.build/repo/docs)
- **Tailwind CSS v4:** [https://tailwindcss.com/docs](https://tailwindcss.com/docs)
- **React Query (Data Fetching):** [https://tanstack.com/query](https://tanstack.com/query)
- **Zustand (State Management):** [https://docs.pmnd.rs/zustand](https://docs.pmnd.rs/zustand)
- **Zod (Schema Validation):** [https://zod.dev](https://zod.dev)
- **HeroUI Native (Mobile UI):** [https://heroui.com](https://heroui.com)
