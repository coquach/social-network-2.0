---
status: accepted
---

# Web E2E Testing Against Deployed Backend

We test the Web application (`apps/web`) end-to-end with Playwright against the deployed backend using dedicated seeded demo accounts (`demo.user039@example.com` and `demo.user040@example.com`, overridable via gitignored `.env.e2e.local`) rather than mocking the API layer or spinning up local microservices. Suites run sequentially (`workers: 1`) with cached Clerk `storageState` sessions, full two-browser realtime coverage for `Conversation` and Stream `Call Session` (using Chromium fake camera/microphone streams), real Cloudinary and `Assistant` smoke checks, and deterministic `page.route` interception only for repeatable `Policy Gate` and `409 POLICY_VERSION_CHANGED` scenarios.

## Considered Options

- **Mocked backend / MSW**: Fast and isolated, but misses real API Gateway contracts, Clerk JWT verification, Socket.IO realtime delivery, Stream WebRTC signaling, and Cloudinary signed uploads.
- **Local Docker/microservices stack**: High fidelity, but heavy to bootstrap locally for a frontend-only monorepo when a deployed backend already exists.
- **Deployed backend with seeded accounts and strict cleanup (chosen)**: Exercises real end-to-end contracts across Web, Clerk, API Gateway, Socket.IO, Stream, Cloudinary, and `Assistant` SSE while keeping local execution simple (`npm run test:e2e`).

## Consequences

- Playwright runs with `workers: 1` to respect API Gateway rate limits (`200 req/min` global, `10 req/min` for `Call Session`, `30 req/min` for media signatures) and avoid concurrent state races between `demo.user039` and `demo.user040`.
- Every created entity is tagged with `[E2E-<runId>]` and removed via API-assisted cleanup in `afterEach`/`afterAll` so failed tests do not pollute the shared environment.
- `Admin Dashboard` specs require optional `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD` in `.env.e2e.local` because backend seed accounts only carry the `user` role; they skip cleanly when unset.
- Native E2E (Maestro for `apps/native`) is explicitly deferred to Phase 2.
