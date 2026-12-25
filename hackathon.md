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
- **Last updated:** 2026-12-25T06:40:21Z

## Partner evidence

- **Convex:** live rooms, shared training, scheduled races, service checks, rate limits and static hosting (`convex/convex.config.ts`, `convex/schema.ts`, `convex/guide.ts`, `convex/shifts.ts`, `convex/probes.ts`, `convex/boards.ts`, `convex/http.ts`)
- **Daytona:** optional build tooling for a disposable reproduction sandbox, tested locally with a simulated remote adapter (`tools/reproduce.ts`, `tools/sandbox/runner.ts`, `tests/sandbox.test.ts`)
- **Mastra:** recording workflow for the Echo opponent and interactive guide (`tools/record.ts`, `game/observation.ts`, `game/echo/north.json`, `game/playback.ts`)
- **Sentry:** captures test-store exceptions and request breadcrumbs through an in-memory SDK transport (`lab/sentry.ts`, `lab/check.ts`, `game/evidence.ts`, `web/components/Proof.tsx`)

## Log

### 2026-12-25 - e80d449

Built six playable incidents around one test order. Added four-seat Convex rooms, a shared clock and HTTP actions to check each repair. Routed the order through a 3D city, with a still view when 3D is unavailable. Captured failures with Sentry. Recorded six Echo runs through Mastra and added replay branches for practice (`lab/store.ts`, `convex/probes.ts`, `convex/shifts.ts`, `game/engine.ts`, `web/city/City.tsx`, `tools/record.ts`).

### 2026-12-25 - 7b92598

Let players build 23 outages and compare crews on a shared board. Added ready rooms, invitations, incident reports and scorecards. Combined the game and HTTP trial routes on Convex static hosting. Added offline play, recovery from a lost connection, a local reproduction command and an optional Daytona runner (`game/blackouts.ts`, `convex/boards.ts`, `convex/http.ts`, `hosting/offline-worker.ts`, `game/report.ts`, `tools/sandbox/runner.ts`).

### 2026-12-25 - fb1be77

Added daily challenges, crew signals and an audience screen for live races. Recorded all 23 custom cases. Made decisions in the interactive guide and completed replays shareable. Exposed the test store’s request and reply bodies and built an offline edition. Exercised 24 concurrent four-seat crews and their spectators on local Convex. Rehearsed phone invitations and a two-player finish with intercepted public-style URLs (`game/daily.ts`, `game/wall.ts`, `web/session.ts`, `web/components/Lesson.tsx`, `web/components/OrderSteps.tsx`, `tools/portable.ts`, `tools/test-crews.ts`, `tools/test-host.ts`).

### 2026-12-25 - 66b97e8

Added a one-terminal multiplayer launch and tested a fresh checkout on alternate ports. Reduced city startup work. Made all 148 recorded decisions inspectable and checked each input against a replay. Added optional playable QR codes to scorecards. Confirmed that an open tab can save a result after losing the network (`tools/local.ts`, `web/city/geometry.ts`, `web/components/EchoDecision.tsx`, `tests/echo.test.ts`, `web/cardTarget.ts`, `e2e/qr.release.ts`, `e2e/resilience.release.ts`).

### 2026-12-25 - 3467677

Made Echo’s mistake playable from the menu and all 29 recordings available offline. Let a crew take over any unfinished step together. Verified 148 shared starts and 442 test orders. Added a shared countdown for up to eight crews with an automatic start if the organizer leaves. In a local race with 32 simulated players and eight spectators, the server checked 48 orders and rejected all 40 duplicate actions (`web/components/RecordedRuns.tsx`, `convex/guide.ts`, `tools/test-handoffs.ts`, `convex/shifts.ts`, `web/components/GroupStart.tsx`, `tools/test-lineup.ts`, `tools/test-crews.ts`).

### 2026-12-25 - 7013dae

Explained unsuccessful repairs using the service state before each attempt. Added retries directly from incident reports. Linked comparisons to the exact recorded decisions and checked the mapping from all 148 guide stops. Kept map labels clear of the controls on the first frame after a phone rotates. Verified an unattended group race with seven deliveries and one timeout on local Convex (`game/repairReview.ts`, `web/components/Report.tsx`, `tests/repair-review.test.ts`, `e2e/review.spec.ts`, `web/city/City.tsx`, `e2e/viewport.spec.ts`).

### 2026-12-25 - 365f84e

Fixed a one-pixel button movement that could block the comparison after a repair. Checked it 18 times across three browsers. Ran four races at once on local Convex. Each used the same eight team numbers for a different outage. All 164 simulated clients saw the correct room or board. The server tested 152 orders and counted one repair in each of 120 competing pairs (`web/style.css`, `e2e/lesson.spec.ts`, `tools/test-crews.ts`, `docs/run.md`).

### 2026-12-25 - 5ca06d1

Made a short gameplay video playable. It stops at Echo’s failed repair. A viewer can open that exact decision, invite a crew or reveal the solution. The page loads each recording only on request. Added an offline edition that embeds the same player and game. Tested recovery after a failed download and a screen rotation on eight emulated touch devices (`echo.html`, `web/clip.ts`, `tools/portable-clip.ts`, `e2e/clip.spec.ts`, `e2e/game.portable.ts`).

### 2026-12-25 - e051d73

Reduced the two 720p clips from 4.87 MB to 2.50 MB. Added a progress bar for connections where the server sends the video in chunks. Verified that a player can lose the connection at 75%, retry and switch to the game during the next download (`public/film/fault.mp4`, `public/film/answer.mp4`, `vite.config.ts`, `web/clip.ts`, `e2e/clip.spec.ts`).
