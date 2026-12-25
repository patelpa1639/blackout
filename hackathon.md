# Hackathon log

- **Project:** Blackout
- **Event:** Build Break
- **What it does:** Up to four players repair a fictional city by tracing a failed store order and proving it can reach dispatch.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** Convex static hosting
- **Convex deployment:** not deployed
- **Components:** @convex-dev/rate-limiter, @convex-dev/static-hosting
- **Partner stack:** convex, daytona, mastra, sentry
- **Convex features:** schema, indexes, reactive queries, mutations, actions, HTTP actions, scheduled functions, components
- **Auth:** none
- **AI models:** Qwen4-35B-FP8
- **Started:** 2026-12-25T01:11:41Z
- **Last updated:** 2026-12-25T03:51:21Z

## Partner evidence

- **Convex:** live rooms, service checks, shared scores, rate limits and static hosting (`convex/convex.config.ts`, `convex/schema.ts`, `convex/shifts.ts`, `convex/probes.ts`, `convex/boards.ts`, `convex/http.ts`)
- **Daytona:** optional build tooling for a disposable reproduction sandbox, tested locally with a simulated remote adapter (`tools/reproduce.ts`, `tools/sandbox/runner.ts`, `tests/sandbox.test.ts`)
- **Mastra:** recording workflow for the Echo opponent and interactive guide (`tools/record.ts`, `tools/observation.ts`, `game/echo/north.json`, `game/playback.ts`)
- **Sentry:** captures test-store exceptions and request breadcrumbs through an in-memory SDK transport (`lab/sentry.ts`, `lab/check.ts`, `game/evidence.ts`, `web/components/Proof.tsx`)

## Log

### 2026-12-25 - e80d449

Built six playable incidents around one test order. Added four-seat Convex rooms, a shared clock and HTTP actions to check each repair. Routed the order through a 3D city, with a still view when 3D is unavailable. Captured failures with Sentry. Recorded six Echo runs through Mastra and added replay branches for practice (`lab/store.ts`, `convex/probes.ts`, `convex/shifts.ts`, `game/engine.ts`, `web/city/City.tsx`, `tools/record.ts`).

### 2026-12-25 - 7b92598

Let players build 23 outages and compare crews on a shared board. Added ready rooms, invitations, incident reports and scorecards. Combined the game and HTTP trial routes on Convex static hosting. Added offline play, recovery from a lost connection, a local reproduction command and an optional Daytona runner (`game/blackouts.ts`, `convex/boards.ts`, `convex/http.ts`, `hosting/offline-worker.ts`, `game/report.ts`, `tools/sandbox/runner.ts`).

### 2026-12-25 - cacc2f1

Added a daily challenge, read-only feeds and crew signals. Recorded all 23 custom cases on the same model as the campaign. Made each recorded decision playable in a guided drill. Exposed actual test-store request and reply bodies, built a standalone offline edition and tuned the controls for small phones. Exercised 24 concurrent four-seat crews and their spectators against a separate local Convex deployment (`game/daily.ts`, `convex/shifts.ts`, `web/components/Lesson.tsx`, `web/components/OrderSteps.tsx`, `tools/portable.ts`, `tools/test-crews.ts`, `tools/test-relay.ts`).
