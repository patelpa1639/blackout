# Blackout

![Blackout. Five minutes to fix the outage. One order to prove it. The city of Port Meridian at night.](public/blackout-card.jpg)

**The store says 200 OK. Nobody can buy anything.** A cache has zero items. The warehouse has 12,402. Your crew has five minutes to find out why.

In Blackout, each building runs part of a fictional store. Inspect a service, make a repair and watch order **B-417** travel through the city again. The lights come back when a test customer can enter, find the right stock, pay $12.99 and get a dispatch ticket.

[Build Break log](hackathon.md) · [How to play](docs/play.md) · [How the tests work](docs/architecture.md) · [Run and verify](docs/run.md)

## Play in the first minute

**Watch for ten seconds, then play.** Open `/echo.html` on the game site. See the repair that cost our AI 30 seconds. The video stops before the solution. Select **Play Echo’s mistake**, then **Take over here**. Try to deliver the order in three repairs. You can also go straight to `/#demo/north?step=2`.

For a guided introduction to the controls, start from the main menu.

1. Open **Guided demo**. A recorded AI operator called Echo investigates the empty catalog. The demonstration takes about 27 seconds. With reduced motion, use **Next step**.
2. Select **Order trace**. Compare the successful HTTP reply with the inventory count. Open a building to read its report.
3. Select **Take over here** before Echo finishes. Try a different repair. Open **Compare repairs** on the results screen. Choose any Echo repair to see it on the map.

Choose **Race Echo** and **Play Echo’s mistake** to reach the North decision from the menu. Select **Recorded Echo** to see which reports it had opened before the mistake.

Select the incident title in the guide to browse all 29 recordings. **Share this step** opens a link to the same decision for another player.

**Want to solve it together?** On any unfinished step, select **Play together** and then **Open crew room**. Invite a teammate. Convex starts your shared practice at the same failed test. Finish the delivery to see how many repairs Echo needed from there.

![A failed catalog check and the illuminated service map in Afterimage](docs/images/afterimage.jpg)

## Start locally

Use Node.js 22.22 or later and npm in a macOS or Linux shell. A fresh checkout can run multiplayer without an account or keys.

```sh
npm ci
npm start
```

Open the **Local** address printed by Vite. On the default port, open [the game](http://127.0.0.1:5173/), [the playable clip](http://127.0.0.1:5173/echo.html), [the guided repair](http://127.0.0.1:5173/#demo) or [Echo’s mistake](http://127.0.0.1:5173/#demo/north?step=2). If that port is busy, use the printed address with the same path. Press **Ctrl+C** to stop both servers.

**One file, offline.** After `npm ci`, run `npm run portable`. Open `release/Blackout-Challenge.html` for the playable clip or `release/Blackout.html` for the game alone. Each file includes the city, campaign, recordings, puzzle builder and reports. Live rooms and standings need the backend.

## Play with other people

- **Play together** reserves up to four seats. Open the invitation in another tab. The host starts the clock. Select **Watch only** to give an observer a separate link.
- **Break the city** lets one person choose the faults. Send the challenge to other crews. Every team gets a fresh copy. **Daily outage** gives everyone the same mystery for one UTC day.
- **Start crews together** lets an organizer release up to eight crews on one countdown. A scheduled Convex function starts the first orders even if the organizer leaves.
- **Open live race board** puts the race on a shared screen. Watch each crew’s order move through Store, Stock, Charge and Dispatch. The screen shows the eight latest active crews and the eight fastest deliveries.
- **Race Echo** gives you a 20-second head start against a recorded model run. Echo can make mistakes. Its times stay off the human leaderboard.
- **Scorecard** saves a PNG of the result. On the hosted site, add a QR code so friends can play the same case or try your guided handoff. The code leaves your private room out.
- **Replay** lets you revisit an earlier test. **Share replay** opens the selected event for a viewer. **Practice from here** starts a separate attempt and leaves the original score intact.
- **Report** explains each missed repair. Select **Retry from test** to go back to the moment before a mistake. The decision log gives you the same option for later mistakes.

![B-417 reached the docks. The city lights are back on.](docs/images/delivery.jpg)

## Verify a repair

```sh
npm run reproduce -- replica cache database cache
```

This starts a temporary local server. The first cache refresh copies the same zero. Switching the read source fixes the database view. Only the second refresh supplies the correct stock. The final order returns `201` and ticket `B-417`. Run `npm run reproduce` to exercise all 29 scenarios.

**Try four races at once.** With `npm start` running on the default ports, open another terminal and run `npm run test:crews -- boards`. Each of four incidents gets eight crews, four players per crew and a spectator in each room. Two players try the same move at once. The [test](tools/test-crews.ts) checks that exactly one repair counts, every spectator sees the correct incident and each board ranks its own crews. It uses 164 simulated connections to local Convex.

## Build Break integrations

| Integration | What to inspect |
| --- | --- |
| [Convex](convex/shifts.ts) | Room state, seat checks, timers, subscriptions, [HTTP trials](convex/probes.ts), [leaderboards](convex/boards.ts) and [static hosting](convex/http.ts). |
| [Sentry](lab/sentry.ts) | The SDK captures synthetic exceptions in memory. An order trace shows the failure, release, event ID and service requests. No Sentry account is needed. |
| [Mastra](tools/record.ts) | A workflow recorded [29 Echo runs](game/echo) with Qwen4-35B-FP8 on a DGX Spark. Playback uses the same [rules](game/engine.ts) as a player. No live inference is needed. |
| [Daytona](tools/reproduce.ts) | Optional developer tool for running the same order test in a disposable private sandbox. The local reproduction and automated tests need no Daytona account. |

All orders, money and outages are simulated. The checks execute against a working test store. No payment processor, real merchant or production service is involved.
