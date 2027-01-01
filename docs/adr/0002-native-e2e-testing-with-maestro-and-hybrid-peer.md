---
status: accepted
---

# Native E2E Testing With Maestro and Hybrid Peer

We test the Native application (`apps/native`) end-to-end with **Maestro CLI** on **iOS Simulator** (primary, with Android Emulator reusing the same YAML flows) against the deployed backend using the same dedicated seeded demo accounts (`demo.user039@example.com` and `demo.user040@example.com`, overridable via gitignored `apps/web/.env.e2e.local`). A thin Node runner (`apps/native/e2e/runner/`) orchestrates Maestro flows, shares API/env helpers with Web E2E (`apps/web/e2e/helpers/`), seeds Simulator test media via `xcrun simctl addmedia`, drives User B actions via API scripts or a headless Chromium Playwright peer (for Stream `Call Session`), and cleans up `[E2E-<runId>]` entities after each run.

## Considered Options

- **Detox**: Tight React Native integration, but requires heavy native build instrumentation and synchronization maintenance across Expo SDK 55 and third-party native modules (`@stream-io/video-react-native-sdk`, `@react-native-firebase/*`, `react-native-track-player`).
- **Dual Simulator Maestro orchestration**: Runs both User A and User B on two booted simulators, but consumes significantly more RAM/CPU and increases synchronization flakiness for realtime `Conversation` and `Call Session` flows.
- **In-app E2E network mock layer**: Would allow running deterministic fault-injection scenarios (`409 POLICY_VERSION_CHANGED`, `Safe Space Intervention`, `Moderation Record` appeals, `Assistant` SSE errors) inside Maestro, but pollutes production/native app code with mock switches.
- **Maestro CLI + Local Debug Build + Hybrid User B Peer + Real Backend Only (chosen)**: Zero native test-runner instrumentation, fast JS iteration with `expo run:ios` + Metro when adding semantic `testID` props, reliable two-user realtime & Stream `Call Session` testing via API/Playwright peer, and strict separation between real-backend Maestro E2E and mocked integration tests (RNTL/Vitest).

## Consequences

- `apps/native` components receive lightweight, semantic `testID` props (`<domain>-<element>`) for icon buttons, tabs, inputs, and key containers, paired with Vietnamese copy assertions where user-visible text matters.
- Clerk Keychain sessions (`expo-secure-store`) are reused across Domains `02`–`10` via an idempotent `_ensure-signed-in.yaml` subflow; explicit sign-out, `(onboarding)/welcome`, and sign-in are exercised in `01-auth-onboarding-policy`.
- Web-only domains (`/marketing`, `Admin Dashboard`, `Assistant Workspace`, responsive viewport, multi-tab sign-out) are excluded; `Assistant Sheet` replaces `Assistant Widget`.
- Deterministic fault-injection scenarios that relied on Playwright `page.route` on Web (`Policy Gate` version conflict `409`, `Safe Space Intervention` banner, `Moderation Record` appeal UI, `Assistant` SSE/card error recovery) are covered by component/integration tests rather than Maestro.
- On iOS Simulator (no physical camera), `Call Session` E2E validates real Stream signaling, incoming call UI, active call screen, controls, `CallMiniOverlay`, and termination against a headless Playwright peer with fake camera/mic streams.
