# Blackout

**A customer taps Pay. The screen freezes. Would you charge them again?**

Blackout is a game for one person or a room of 64. Pick a fix, read one new clue and make your final call. A test store tries **both** fixes on copies of the same order. Compare the receipts. Can you get one package out of Port Meridian with fewer mistakes than Echo, a recorded AI operator?

[Play Blackout](https://lovely-oriole-237.convex.site/) · [Try with hints](https://lovely-oriole-237.convex.site/guide.html) · [Host a vote](https://lovely-oriole-237.convex.site/#host) · [Watch the 81-second demo](https://lovely-oriole-237.convex.site/#film/demo)

[Week 2 entry](https://buildbreak.sh/profile/pranav-patel) · [Download the film](public/film/blackout.mp4) · [Play guide](docs/play.md) · [Build Break log](hackathon.md) · [How it works](docs/architecture.md) · [Run the tests](docs/run.md)

![Blackout opens over a dark city. Choose Find the receipt or Charge again.](docs/images/checkout.jpg)

## Run locally

Use Node.js 22.22 or later and npm in a macOS or Linux shell. The first run downloads a local Convex server. No account or API key is required.

```sh
npm ci
npm start
```

Open [Blackout](http://127.0.0.1:5173/). If port 5173 is busy, use the **Local** address Vite prints. Select **Intro** for the six-second setup or go straight to A or B. Only the final call counts. Press **Ctrl+C** in the terminal to stop both servers.

## Try the live game

| Try this | What happens |
| --- | --- |
| [Play with a guide](https://lovely-oriole-237.convex.site/guide.html) | Try a practice order. Get a hint when each clue appears. It keeps your saved order and live seats separate. |
| [Two identical timeouts](https://lovely-oriole-237.convex.site/#start/beacon) | Pick **Charge again**. Read the ledger. You can still switch. Finish three decisions and select **Play the flip side**. New clues reverse all three answers. See who wins across six calls. |
| [A room on one laptop](https://lovely-oriole-237.convex.site/#rehearse) | Select **Start rehearsal**. Control the host and cast one vote through a second live client. Try the wrong fix, reveal the clue, then change your vote. |
| [A real audience](https://lovely-oriole-237.convex.site/#host) | Host a timed vote or choose **Discuss**. Counts for A and B stay hidden until both votes close. On a hosted site, phones can join with a QR code. On localhost, use a second tab. |
| [A harder repair](https://lovely-oriole-237.convex.site/echo.html) | Watch Echo make a mistake. Take over the city at that exact step. Beat its repair count on your own or invite a crew. |

**Play offline.** [Download the demo ZIP](https://github.com/patelpa1639/blackout/releases/latest/download/Blackout-demo.zip). The ZIP includes both orders, a harder repair challenge and the captioned film. Extract it and open `Blackout-Guide.html` in a desktop browser. Live rooms require an internet connection.

**Build your own copy.** Run `npm run portable` after installation. Open `release/Blackout-Guide.html` for a coached first order. The guide follows your decisions and suggests a line you can say out loud. For the game alone, open `release/Blackout.html`. It contains the city, checkout intro, AI recordings and solo cases. Live rooms and standings need the server.

## See both outcomes

The first payment went through in this example. One fix retrieves the receipt. The other charges the customer twice. In a different order the first payment never went through. The screen freeze alone cannot tell you which happened.

![Two test receipts show one payment of $12.99 and a double charge of $25.98.](docs/images/receipts.jpg)

Select **Replay votes** to see how many voters switched each way. You can drag through a scripted 64-player vote on your own. In a live room the replay uses that room’s totals.

Select **What if?** to try the other clue. At Checkout, select **Try rapid taps**. Send seven more taps to two copies of the order. Can you keep the bill at $12.99? Open **Inspect tests** for the requests, responses and Echo’s exact inputs. Finish Market and Docks. Select **Watch delivery** for a replay of your own decisions.

All money, customers and outages are simulated. No card, merchant, payment provider or production system is involved.

## Put it on a projector

Use the [five-minute host guide](docs/host.md) for a live group. It includes the questions, a suggested pace and the sources for each exercise.

![A scripted test room of 64. A gained 21 votes, 33 voters switched choices and 27 changed to the correct answer.](docs/images/room.jpg)

This is a load test with **64 scripted voters**. A rose from 29 to 50 votes. That net change hides six switches in the other direction. Blackout pairs the two votes from each seat to count switches and improvements. Ask the room, **“Which line of the ledger changed your mind?”**

After the rematch, **Compare orders** shows which choice worked under each clue. The host can save aggregate results. A shared challenge opens a fresh order without the room code or prior votes.

## Verify it

From a second terminal, run the following commands.

```sh
npm run verify
npm run reproduce -- order
npm run test:votes -- replay
```

The first command checks types, runs unit tests and builds the app. The second checks 48 outcomes across eight orders. The last uses the running local Convex server to recreate the scripted vote counts for a 64-seat room and its rematch. To see the game through each voter’s eyes, [replay all 64 browsers](docs/run.md#inspect-the-voters) and open the offline report.

## Under the hood

| Integration | What it does |
| --- | --- |
| [Convex](convex/votes.ts) | Accepts ballots, enforces phases and deadlines, pairs votes and publishes live results. It also runs [crew games](convex/shifts.ts), [order checks](convex/probes.ts) and [site hosting](convex/http.ts). |
| [Mastra](tools/record-calls.ts) | Recorded [nine decisions](game/callTape.json) with Qwen4-35B-FP8 on a DGX Spark. The model saw the same reports and clues as the player. [29 longer incident runs](game/echo) use the same approach. Playback needs no inference server. |
| [Sentry](lab/sentry.ts) | Captures failures in the test store. The SDK keeps the events in memory so players can inspect them without sending data to Sentry. |
| [Daytona](tools/reproduce.ts) | Optional developer path to reproduce a test in a disposable sandbox. The default checks run locally. See the [scope and limits](docs/run.md#optional-developer-tools). |

## Stay for the city

**All modes** opens the five-minute game. Inspect services, race Echo, build an outage or launch eight four-person crews together. A green status code can hide an empty shelf. The city lights come back when a customer can actually order.

![B-417 departs Port Meridian after checkout, inventory and dispatch succeed.](docs/images/shipped.jpg)
