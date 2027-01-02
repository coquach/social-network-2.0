# Sentimeta Native E2E (Maestro)

End-to-end test suite for `apps/native` powered by **Maestro CLI** against the deployed backend (see [ADR 0002](../../../docs/adr/0002-native-e2e-testing-with-maestro-and-hybrid-peer.md)).

## Architecture

- **1-Simulator + Hybrid Peer**: User A (`demo.user039@example.com`) runs on a local iOS Simulator via Maestro, while User B (`demo.user040@example.com`) is driven via pure-Node Clerk Frontend API calls (`runner/hybrid-peer.ts`) using `.playwright/auth/` sessions.
- **Zero Production Mocks**: Every flow exercises the real backend, real Socket.IO delivery, real Stream Audio `Call Session`, and real `Assistant` SSE streaming. Fault-injection mocks (`Policy Gate` 409, `Safe Space Intervention`, `Assistant` SSE errors) stay in Vitest / shared unit tests.
- **Auto-Cleanup**: Entities tagged with `E2E-NATIVE-...` (posts via `/posts/me`, groups via `/groups/my-groups`) are swept automatically after every run.

## Prerequisites

1. **Java 17+** (required by Maestro CLI)
2. **Maestro CLI** (free, open-source):
   ```bash
   brew trust --formula mobile-dev-inc/tap/maestro
   brew install mobile-dev-inc/tap/maestro
   ```
3. **iOS Simulator + Local Dev Build**:
   ```bash
   # Build and install on iOS Simulator (ad-hoc signed so Clerk Keychain / expo-secure-store works)
   npm run ios --workspace sentimeta-native
   # Keep Metro running while iterating on JS/testIDs
   npm run dev --workspace sentimeta-native
   ```
   > **Corporate TLS proxy (Cisco Umbrella)**: If the Simulator shows a blank screen or TLS `-9802` error against Clerk, export `Cisco Umbrella Root CA` from macOS System Keychain and trust it in the Simulator with `xcrun simctl keychain <UDID> add-root-cert <cert.cer>`.
4. **Test Credentials**: Reads `apps/web/.env.e2e.local` (or `apps/native/.env.e2e.local`) and defaults to the seeded demo accounts (`demo.user039@example.com` / `demo.user040@example.com`).

## Coverage (16 Flows: 8 `@smoke` + 8 `@full`)

| Domain | Smoke Flow | Full Flow |
|---|---|---|
| 01. Auth, Onboarding & `Policy Gate` | `01-auth-onboarding-policy.smoke.yaml` | `01-auth-onboarding-policy.full.yaml` (Sign-out → deep-link guard → Sign-in recovery) |
| 02. Feed, Posts & Media (+ Domain 10) | `02-feed-posts-media.smoke.yaml` | `02-feed-posts-media.full.yaml` (Emotion filter, `ONLY_ME` XSS post, react, comment whitespace guard, comment & reply thread, UI delete post) |
| 03. Social Graph, Profile & Search | `03-social-profile-search.smoke.yaml` | `03-social-profile-search.full.yaml` (Hybrid User B friend request → Accept → Unfriend → Send → Cancel; Bio edit & restart persistence) |
| 04. Groups & `Group Admin` | `04-groups-group-admin.smoke.yaml` | `04-groups-group-admin.full.yaml` (Discovery, Create modal, Hybrid test group + User B join request → `Group Admin` Settings save, Approve request, Members admin controls, Logs) |
| 05. `Conversation` & Realtime (+ Domain 10) | `05-conversations-realtime.smoke.yaml` | `05-conversations-realtime.full.yaml` (Hybrid User B realtime message → whitespace guard → XSS-safe message → long-press Reply → Delete message) |
| 06. `Call Session` (Stream) | `06-call-session-stream.smoke.yaml` | `06-call-session-stream.full.yaml` (Real Stream Audio `Call Session` dialing → caller cancel) |
| 07. `Assistant Sheet` | `07-assistant-sheet.smoke.yaml` | `07-assistant-sheet.full.yaml` (Real SSE multi-thread isolation `ALPHA`/`BETA`, Copy reply, Disclaimer, Thread delete) |
| 08. Emotions, Notifications & Settings (+ Domain 10) | `08-emotions-notifications-settings.smoke.yaml` | `08-settings-theme-defensive.full.yaml` (Notification toggle, `#proactive-ai` toggle, Activity & Moderation History, Theme Light↔Dark restart persistence, Home Feed scroll) |

## Running Flows

```bash
# Smoke suite across all 8 applicable domains (runs in one Maestro session)
npm run test:e2e:native:smoke

# Full suite (runs all @smoke + @full flows)
npm run test:e2e:native

# Single domain flow
node apps/native/e2e/runner/run-e2e.ts --flow 02-feed-posts-media.full

# Dry-run flow discovery (no simulator required)
node apps/native/e2e/runner/run-e2e.ts --smoke --dry-run
```
