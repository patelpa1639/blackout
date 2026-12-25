# Hackathon log

- **Project:** Blackout
- **Event:** Build Break
- **What it does:** One player or up to 64 voters try to beat a recorded AI on a frozen $12.99 order. Pick a fix, read a clue and choose again. The store runs both fixes and prints both receipts.
- **Live app:** https://lovely-oriole-237.convex.site
- **Repo:** https://github.com/patelpa1639/blackout
- **Frontend:** Convex static hosting
- **Convex deployment:** https://lovely-oriole-237.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/static-hosting
- **Partner stack:** convex, daytona, mastra, sentry
- **Convex features:** schema, indexes, reactive queries, mutations, actions, HTTP actions, scheduled functions, components
- **Auth:** none
- **AI models:** Qwen4-35B-FP8
- **Started:** 2026-12-25T01:11:41Z
- **Last updated:** 2026-12-25T21:03:19Z

## Partner evidence

- **Convex:** live ballots, timed reveals, crew races, trials, rate limits and static hosting (`convex/votes.ts`, `convex/voteTests.ts`, `convex/convex.config.ts`, `convex/schema.ts`, `convex/guide.ts`, `convex/shifts.ts`, `convex/probes.ts`, `convex/boards.ts`, `convex/http.ts`)
- **Daytona:** optional build tooling for a disposable reproduction sandbox, tested locally with a simulated remote adapter (`tools/reproduce.ts`, `tools/sandbox/runner.ts`, `tools/sandbox/order.ts`, `tests/sandbox.test.ts`)
- **Mastra:** recording workflows for the nine decisions and the 29 longer incidents (`tools/record-calls.ts`, `game/callTape.json`, `tools/record.ts`, `game/observation.ts`, `game/echo/north.json`, `game/playback.ts`)
- **Sentry:** captures test-store exceptions and request breadcrumbs through an in-memory SDK transport (`lab/sentry.ts`, `lab/calls.ts`, `web/calls/Evidence.tsx`, `lab/check.ts`, `game/evidence.ts`, `web/components/Proof.tsx`)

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

### 2026-12-25 - 9d0fb2d

Built the payment, stock and dispatch decisions. The store tests both fixes on separate copies. Mastra recorded one first pick and two possible final picks at each stop. Kept Echo’s mistake when the first payment had closed unpaid (`lab/manifest.ts`, `lab/calls.ts`, `game/calls.ts`, `tools/record-calls.ts`, `game/echoCalls.ts`).

### 2026-12-25 - 69d5eb2

Added private phone ballots and a shared screen. Convex accepts one pick per seat per question. Only paired votes can count as a switch. Tested three 64-seat rooms at once with scripted clients. Timed votes also finish without the host (`convex/votes.ts`, `convex/voteTests.ts`, `web/calls/VoteRoom.tsx`, `tools/test-votes.ts`).

### 2026-12-25 - c9adf0d

Added a discussion mode, rematch, challenge card and debrief. Let anyone rerun six outcomes by name without supplying votes or a room code. Compared 48 outcomes across all eight orders. Rejected reused event IDs (`lab/order.ts`, `game/recap.ts`, `web/calls/Verify.tsx`, `tools/sandbox/order.ts`).

### 2026-12-25 - 88e3db4

Followed order B-417 out to sea in a replay of the actual choices. Added a one-device rehearsal with a live presenter and one voter. A small screen switches to the role that needs to act (`web/calls/Delivery.tsx`, `web/calls/Rehearsal.tsx`, `e2e/rehearsal.spec.ts`).

### 2026-12-25 - bc4a60c

Replaced the first menu with a decision. Let players change the clue and compare their fix under both conditions. Added a third checkout experiment that repeats the original payment ID (`web/components/Opening.tsx`, `web/calls/Experiment.tsx`, `lab/calls.ts`, `e2e/calls.spec.ts`).

### 2026-12-25 - 5c1f109

Shot the two receipts, a 64-seat simulated vote and the delivery. Cut a six-second intro that hands the question to the player and an 81-second narrated walkthrough. Added direct media playback with seeking (`web/components/Film.tsx`, `public/film/blackout.mp4`, `hosting/film.ts`, `e2e/film.release.ts`).

### 2026-12-25 - 2691908

Compared two orders with the same symptoms and opposite clues. The previous room contributes only final counts to the comparison. Individual ballots reset on the rematch (`web/calls/Comparison.tsx`, `convex/votes.ts`, `e2e/votes.spec.ts`).

### 2026-12-25 - 81804a5

Kept the intro playable offline. Fixed short landscape layouts and preserved the invitation after a failed download. Checked startup failure and recovery in three browser engines (`hosting/offline-worker.ts`, `e2e/startup.spec.ts`, `e2e/startup.release.ts`).

### 2026-12-25 - 6c0b662

Wrote a five-minute host exercise. Added worked receipts and reproducible checks. Verified the two standalone files offline and decoded the vote link in the local hosting rehearsal (`docs/host.md`, `docs/play.md`, `docs/run.md`, `e2e/game.portable.ts`, `tools/test-host.ts`).

### 2026-12-25 - df2e823

Let people practice the first order offline with a guide that follows visible decisions. Tested accepting and ignoring a tip, changing a clue, restarting and finishing both orders with the network disconnected. Fixed the short phone layout. Checked the buttons on ten screens at 50 sizes in each of three browser engines (`tools/portable-guide.ts`, `web/walkthrough/guide.ts`, `web/walkthrough/lines.ts`, `e2e/walkthrough.portable.ts`).

### 2026-12-25 - 93579dc

Ran a two-hour session with 64 scripted seats. Checked reconnection at 119 minutes and removal of seats and ballots on expiry. Kept a short manual-close version for local checks (`tools/test-lifetime.ts`).

### 2026-12-25 - 2af0310

Added a replay of vote changes. The host sees room totals. A solo player can drag through the 64-seat rehearsal. Replayed both orders against local Convex. Checked six vote splits, 768 accepted ballots and 768 rejected duplicates. Kept missing ballots out of the switch count (`game/voteReplay.ts`, `web/calls/VoteReplay.tsx`, `e2e/vote-replay.spec.ts`, `tools/test-votes.ts`).

### 2026-12-25 - 243f4c6

Recut the demo to show why a gain of 21 votes can hide 33 changes. Updated the host exercise and solo walkthrough with real screens from the scripted test (`public/film/blackout.mp4`, `docs/host.md`, `docs/play.md`).

### 2026-12-25 - 18052f0

Added a guided order that leaves saved games and live seats alone (`web/practice.ts`, `guide.html`).

### 2026-12-25 - faaa7b2

Sent up to seven more taps through two copies of a checkout. Let players inspect each response and both bills (`lab/taps.ts`).

### 2026-12-25 - 045b63f

Kept a fast second tap from locking in a vote. Allowed a different action between taps (`web/calls/taps.ts`).

### 2026-12-25 - 8fd5e2a

Ran a host, a viewer and 64 scripted voters in 66 isolated tabs. Saved the room for offline review (`tools/test-classroom.ts`, `tools/classroom.html`).

### 2026-12-25 - de622bc

Aligned the bills on phones and kept the return button in view (`web/calls/experiment.css`).

### 2026-12-25 - 2b3c9b0

Scored both orders together. The challenge link hides the answers. Replayed all six calls with 64 scripted voters. All 66 tabs saw the same 6 to 5 finish (`game/comparison.ts`, `web/calls/Comparison.tsx`).

### 2026-12-25 - c1be009

Published the site and source. Checked the gallery card. Tried the demo, both orders and a live vote signed out (`README.md`).

### 2026-12-25 - 40d5430

Reproduced a missed scan at 432 pixels. Enlarged the scorecard code and tested three sizes in three browsers (`web/calls/slip.ts`, `e2e/qr.release.ts`).
