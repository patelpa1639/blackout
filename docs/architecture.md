# What makes the city light up

Blackout has two games. **Make the call** runs two fixes from the same starting conditions. A solo player or up to 64 voters can compare their picks with a recorded model. **Full incidents** let a crew of up to four inspect, repair and retest a longer outage.

## The $12.99 decision

[The report](../game/calls.ts) says the payment timed out. [The test store](../lab/manifest.ts) can lose the reply **after** recording a charge or close the attempt **before** taking payment. Both paths show the same failure. A [new clue](../lab/calls.ts) reads the ledger.

| Starting state | A. Find the receipt | B. Charge again with a new ID |
| --- | --- | --- |
| One settled charge | $12.99 and the original receipt | $25.98 across two payments |
| Closed with no charge | $0 and no receipt | $12.99 and one receipt |

Each outcome comes from requests to a separate instance of the store. The game uses Web `Request` and `Response` objects in memory. No request reaches a real merchant. The amount is stored as an integer number of cents. **What if?** also retries the original payment ID. The simulated store returns the existing receipt with status `200` or rejects the closed unpaid ID with `409`. That behavior is specific to this store.

[Rapid taps](../lab/taps.ts) copies the checkout immediately after the first timeout. It starts up to seven additional requests per copy before waiting for the replies. All use the original payment ID on one side. Each has a new ID on the other. Both sides read the ledger after the batch. The game checks the count and amount against the stored payments. A repeated success response can point to an existing receipt, so counting responses would overstate the bill. A duplicate charge creates an inspectable Sentry event in memory.

Market checks whether a stock refresh produces an item that can actually be packed. Docks checks whether clearing idle connections or pausing bulk jobs frees a lane for the shipment. Each stage has two possible starting conditions, for eight orders. The successful branch supplies the assumptions for the next stage. A miss still counts. **Play the flip side** inverts all three conditions.

[Echo’s recorder](../tools/record-calls.ts) uses Mastra to collect one first pick and both possible final picks at each stop. [Playback](../game/echoCalls.ts) checks the prompt against the [recorded evidence](../game/callTape.json). The model gets the same symptom and possible fixes as the player. Only the final prompt includes the clue. The model can make a bad call. Playback preserves it.

## Follow a live vote

1. The host opens a room. A six-character code identifies it. The [client](../web/calls/useVoteRoom.ts) keeps separate random credentials in tab storage for presenting and voting.
2. [Convex](../convex/votes.ts) assigns up to 64 seats. A ballot writes to its own row. The server checks the seat, phase number and deadline. Only one write per seat and question can succeed.
3. Separate subscriptions carry the common screen, participation count and each tab’s private picks. No A or B totals are published while voting is open. A voter can still see their own locked choice.
4. A timed vote uses server deadlines. **Discuss** waits for the host between steps. A late action must match the current revision, a number that changes on every phase transition.
5. [Server tests](../convex/voteTests.ts) read the clue or try both fixes. The server checks that it still needs that answer before publishing. The [tally](../game/audience.ts) uses only paired ballots to count switches. It uses all final votes for the majority.
6. A rematch keeps the seats and code. It clears previous votes and keeps only per-stop totals and correct counts for comparison after the next order. Closing the room or reaching its two-hour deadline removes the room and ballots.

[Rehearsal](../web/calls/Rehearsal.tsx) opens both roles on one device. The two screens use the same Convex functions as a live audience. There is one human-controlled ballot. The 64-voter scenes in the demo and README use scripted clients.

[Vote replay](../game/voteReplay.ts) draws a dot for each vote. The animation uses aggregate counts. It never needs seat identifiers. Crossing dots show confirmed switches only. When some voters missed a round, the grid fades out all other dots and draws the remaining totals again. The cost example uses only voters who made both picks. The solo replay uses scripted counts from two local games. Run `npm run test:votes -- replay` to reproduce them.

## Verify the six outcomes

[The order endpoint](../lab/order.ts) accepts a name such as `GET /order/beacon`. It takes no votes or credentials. It runs all six outcomes again with caching disabled. [Verify](../web/calls/Verify.tsx) compares requests, replies, recorded AI inputs and outputs, and Sentry evidence. It allows object keys to change order. A fresh event ID is required for each new failure. A cached reply cannot pass by repeating the original IDs.

When working offline the browser runs the same test locally. This check establishes reproducibility of the synthetic store. It cannot verify the identity of a player or certify a leaderboard result.

## Follow B-417 in the full game

The [store](../lab/store.ts) gives each test a fresh inventory configuration, payment ledger, connection pool and dispatch queue. The customer and the handlers exchange Web Standard `Request` and `Response` objects in memory. One outer HTTP request runs the exercise in a shared room. No live payment requests leave the exercise.

| Attempted request | Condition for continuing | Possible failure |
| --- | --- | --- |
| `GET /store` | The entrance accepts shoppers. | The main route is closed. |
| `GET /catalog` | The saved item count matches the warehouse. | A stale cache can answer `200` with zero items. |
| `POST /payments` | The terminal charges 1,299 cents. | Release 2.8 sends `amount`. The terminal expects `amountCents`. |
| `POST /orders` | The queue returns the paid ticket B-417. | Idle workers hold all eight database connections. |

The customer stops on the first failed check. A test records only attempted requests. The [trace viewer](../web/components/OrderSteps.tsx) displays the actual fixture message bodies. It compares the selected order with its immediate predecessor. Older rooms without saved bodies keep their original summaries.

**Why the database matters.** The cache reads stock from a replica. If that copy is behind, a refresh just saves zero again. Changing the source fixes one fault. The next refresh supplies the correct stock. In [the engine](../game/engine.ts), changing the source therefore counts as progress even if the order still fails at the catalog.

## From a click to a crew result

1. [The client](../web/session.ts) sends the service, seat credential and current test number. It subscribes to room state and the crew roster. A distinct read-only feed lets an observer follow the same state.
2. [A Convex mutation](../convex/shifts.ts) checks the seat, rate limit, phase and test number. A mutation is a transaction. It records the pending repair, stops the decision clock and schedules the test. Concurrent submissions against an old test number cannot apply twice.
3. [A scheduled action](../convex/probes.ts) asks the server for the current repair sequence. It calls [the trial route](../convex/http.ts). If that request fails, the action runs the same code inside Convex. An eight-second retry covers interrupted work. The trace identifies which path completed the turn.
4. An internal mutation checks that the room still needs that result. It records the report, updates the clock and schedules the next deadline. Stale timeouts and duplicate test completions have no effect.
5. A verified timed win on a shared challenge updates [the board](../convex/boards.ts) in the same transaction. Rankings use elapsed milliseconds and crew number. Practice, offline runs, spectators and Echo do not create leaderboard entries.

[The schema](../convex/schema.ts) keeps shifts, members, feeds and boards separate. Indexes support lookups by room and UTC day. Scheduled functions remove game records after 30 days. The [rate limiter and static host](../convex/convex.config.ts) are registered Convex components.

## A shared screen without the answers

**One start for eight crews.** The organizer’s tab generates a separate random key for a group race. [The board](../convex/boards.ts) checks that key before accepting a countdown. Its public queries return only the lineup count, start time and public standings. The first entry schedules an automatic start. An organizer can move it forward to five seconds from now.

[One server transaction](../convex/shifts.ts) checks the scheduled time, releases the numbered rooms and schedules their first order tests. The older job is harmless because the board has already started. Each clock begins when that room receives its own result. After the group launch, later attempts use the same standings and get new crew numbers. [The local test](../tools/test-lineup.ts) exercises both start paths, duplicate requests, organizer access and the rematch.

The [race board](../web/components/RaceWall.tsx) uses a separate Convex subscription. The audience gets the top eight results and at most eight active crews. A composite index on board, phase and crew number supplies the nine newest records in each active phase. Merging the lists lets the server detect more than eight active crews without loading every room. Ordinary players subscribe to the smaller standings query.

The [public progress fields](../game/wall.ts) include a crew number, test count, completed checks, penalties and timing. A failed catalog check counts as a stop even if the status is 200. The display uses the time supplied by the server. It hides the countdown while disconnected. Inspection records, links to individual rooms, participant keys and service choices stay out of this feed.

## Evidence and replay

**Sentry.** [The drill client](../lab/sentry.ts) creates a fresh SDK client and scope for each failed order. It captures the synthetic exception, release and a breadcrumb for each attempted request. A breadcrumb is a short record of what happened before the error. The final step can be an error even with a successful status code. A custom in-memory transport captures the event without sending it to an external Sentry project. [Grouping](../game/evidence.ts) uses the service and error type and stops at the selected point in the replay.

**Mastra.** [The recording workflow](../tools/record.ts) ran Qwen4-35B-FP8 on a DGX Spark for the six campaign incidents and 23 custom outages. The model received a [limited view](../game/observation.ts) of the city. In custom runs, an unopened service exposes its job, with its findings and repair hidden. The model picked an inspection or repair. The game measured each decision and computed the result. The [recordings](../game/echo) include the mistakes.

[Playback](../game/playback.ts) repeats the decisions through the same checks. It verifies times, penalties and delivery. For example, [North](../game/echo/north.json) has two ineffective repairs. Those cost Echo 60 seconds. The race gives the player a separate 20-second head start. The [guided demonstration](../game/lesson.ts) advances at reading speed and offers an unranked handoff at each unfinished test.

**Decision evidence.** [What Echo saw](../web/components/EchoDecision.tsx) reconstructs the model input before the selected decision. It counts earlier repairs to identify the correct order test. Only services inspected before the decision have a report and an available repair. The guide and recorder use the same view of the order. The [parity test](../tests/echo.test.ts) compares all 148 decision inputs with the same runs advanced one move at a time. A downloadable JSON file contains just the game input. No account or live model is needed.

**Shared handoff.** The [Convex action](../convex/guide.ts) accepts an incident, a step and the host’s seat credential. It replays the stored decisions, checks the clock and rebuilds the selected test. An internal mutation creates a separate practice room. No player supplies the repair history. The room and viewer queries hold back Echo’s remaining route until the attempt ends. The [integration check](../tools/test-handoffs.ts) compares the initial test with the guided evidence, alternates repairs between two seats and checks the read-only feed against the players’ result.

**Rewind.** A practice branch reconstructs the service configuration at an earlier test. Only changes that actually altered a service survive when nested histories are shortened. The new attempt gets a fresh clock. No points or identity transfer from the source room.

**Repair review.** [Explanations](../game/repairReview.ts) use the service state immediately before the chosen repair. The two comparison columns start at the same test and apply their own changes. A report row shows the test after the repair. Its retry button starts from the preceding test. [Recorded links](../game/recording.ts) preserve the original decision numbers, including inspections omitted from the comparison. The [browser tests](../e2e/review.spec.ts) cover retries before different mistakes in the same game and the original score after returning.

**Shareable cards.** The [public link](../web/cardTarget.ts) takes the site origin and scenario name. A recorded handoff can add the step number. Paths, tracking fields, private room handles, live board identifiers and repair sequences never enter the code. The [scorecard](../web/scorecard.ts) draws the code only on request. The [browser test](../e2e/qr.release.ts) downloads the actual PNG, scales it to 640 pixels, reads its code and opens the original decision.

**Daytona.** The optional [sandbox runner](../tools/sandbox/runner.ts) bundles only the reproduction program and the selected plan. It requests a private, ephemeral sandbox with networking blocked, runs one fixed command and requests deletion in a `finally` block. Tests exercise the real bundle locally and simulate the remote adapter. No remote sandbox is required for gameplay.

## Rendering and offline play

[Three.js](../web/city/renderer.ts) renders a city built from procedural geometry, lights, traffic and harbor reflections. The [order path](../web/city/journey.ts) follows the attempted services. The [still view](../web/city/Still.tsx) projects the same state and controls onto pre-rendered city artwork when 3D is unavailable. Buildings have keyboard-accessible HTML controls.

The [optional service worker](../hosting/offline-worker.ts) caches a versioned list of public assets. It saves the guide, checkout intro and poster. It excludes rooms, trials, order proofs, the full demo and subscription traffic. The [standalone edition](../tools/portable.ts) embeds its assets, omits deployment configuration and blocks outgoing connections. Both run the same store locally. Neither can submit an offline score.

[The practice page](../guide.html) loads the hosted game on the sample order. [The portable guide](../tools/portable-guide.ts) embeds the standalone game unchanged. Both use a [separate frame](../web/practice.ts) with in-memory storage and no Convex client. The [build](../tools/guide-clues.ts) runs six pairs of fixes and maps each clue to its working fix. A [guide script](../web/walkthrough/guide.ts) watches public elements in that frame. It displays a hint once the matching clue becomes visible. It has no access to a live room.

[The intro](../web/components/Film.tsx) stops at the question. Picking a fix transfers the current order into play. `/#film/demo` offers the 81-second recording with a chapter list and transcript. A [media route](../hosting/film.ts) supports HTTP range requests so a player can seek to a section of the MP4. The [saved game](../hosting/offline-worker.ts) also handles those requests for the six-second intro.

The older [playable repair clip](../echo.html) has its own page. The [player](../web/clip.ts) loads each captioned recording on request. Watching the mistake transfers 0.87 MB of video. The 1.63 MB solution is a separate download. Entering the game uses the same North bookmark as a shared guide. This does not copy tracking fields or start a new room.

Convex can send data in chunks without a total length. The [build](../vite.config.ts) puts the two file sizes in the clip page so the progress bar can count incoming bytes. The player opens a local copy in the browser for seeking. A stalled or interrupted download can be retried. The link to take over the order stays available throughout.

The [offline build](../tools/portable-clip.ts) embeds both videos and starts the game in the same document. The videos use original game footage. The narration, music and effects were created with Sound.

[Run and verify](run.md) · [Play](play.md) · [Back to Blackout](../README.md)
