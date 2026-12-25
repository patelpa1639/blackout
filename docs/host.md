# One order, two votes

**A five-minute discussion for one host and 1 to 64 voters.** Your goal is to name the evidence that made a fix safe to try in a fictional store. No engineering experience is required.

> A shopper taps Pay for $12.99. The screen freezes. The shopper has no receipt. Would you look for the receipt or charge again?

## Practice alone

After [building the offline files](run.md#offline-options), open `release/Blackout-Guide.html`. Choose B. Switch to A when you see the ledger. Open **What if?**. The guide includes a line to say aloud at each step. The offline file uses a sample order. A live room can start with either payment outcome.

## Before people join

On the shared screen, open **Host a vote**. Choose **Discuss**. Select **Create vote room**. Keep this tab open. On a hosted site, put the QR code on screen. People can also select **Join a vote** and enter the code. Leave time for someone to join before you select **Start voting**.

Testing this alone? Open [a local rehearsal](http://127.0.0.1:5173/#rehearse) after [starting the game](run.md#play-locally). Select **Start rehearsal**. The left screen is your projector. The right screen is a voting phone. Small screens switch roles for you.

## Run the exercise

| Time | What to say | What to do |
| --- | --- | --- |
| 0:00 | “Your first pick is free. Choose on your own.” | Read the shopper’s problem. Wait for the participation lights. Keep the totals hidden. |
| 0:30 | “What can you tell from this record? What is still uncertain?” | Select **Show clue**. Give pairs 20 seconds to talk. |
| 1:00 | “You can keep your pick or change it.” | Select **Open final vote**. Wait for votes. Select **Test both fixes**. |
| 1:30 | “What does the other receipt tell you?” | Compare both receipts. Select **Replay votes**. Show Echo’s pick before moving to Market. |
| 2:00 | “Which stock count can the packing team use?” | Repeat the two votes. Check whether the item actually packed. |
| 3:00 | “What is using the last shipping lane?” | Repeat at Docks. Check the dispatch ticket. |
| 4:00 | “Which clue would have changed your answer?” | Open **Room results**. Save the debrief before a rematch. |

Use the timing as a guide. Discuss mode waits for you. A room lasts two hours. In a timed game, the server moves on automatically.

## Listen for the clue

| Stop | Ask before the second vote | Check after the tests |
| --- | --- | --- |
| Checkout | “Did the payment fail, or just the reply?” | A closed attempt may have one charge or none. Check the ledger before choosing a fix. |
| Market | “Which stock count can we trust and reach?” | A successful request can return zero from an old copy. The warehouse may also be unavailable. |
| Docks | “What is holding all eight lanes?” | A restart releases idle connections. Active bulk jobs return after a restart. |

If everyone agrees immediately, ask what evidence would make the other choice correct. Then try **Play the flip side**. Keep the same seats. Change all three clues. Use **Compare orders** to show why memorizing a letter fails. Check the room’s score against Echo across all six calls. Each voter can see their own score on their device.

## Read the room

![The first vote favored B. The final vote favored A. The host sees both distributions.](images/room.jpg)

In this **scripted test**, 29 votes went to A at first and 50 went to A at the end. A total of 33 voters switched. Of these, 27 moved to the correct answer. Six moved away. Ask a volunteer to explain the appeal of the other choice.

On a result screen, select **Replay votes**. Drag from **First** to **Final**. A crossing light shows one person who voted twice and switched. If someone missed a round, the other dots fade to show the new totals. In a timed room the clock keeps running. Use **Discuss** if you want time to talk.

Count paired ballots when discussing switches. Late arrivals can change the final totals without having cast a first vote. The score describes this room’s decisions. It does not measure long-term learning.

## Where the exercise comes from

- [Cornell’s peer discussion activities](https://teaching.cornell.edu/teaching-resources/active-collaborative-learning/collaborative-learning/incorporating-short-peer) describe individual voting, discussion, a second vote and a debrief. Blackout adds a new clue between votes.
- [Google’s guide to on-call training](https://sre.google/sre-book/accelerating-sre-on-call/) describes group practice with imagined failures. The [monitoring chapter](https://sre.google/sre-book/monitoring-distributed-systems/) explains how a successful request can hide the wrong content. The [overload chapter](https://sre.google/sre-book/addressing-cascading-failures/) discusses reducing work under load.
- [Stripe’s guide to idempotency](https://stripe.com/blog/idempotency) explains how a lost reply can leave a client unsure of the outcome and how repeat requests can use the same ID. Blackout uses its own small payment model. No money moves.

[How to play](play.md) · [Technical walkthrough](architecture.md) · [Back to Blackout](../README.md)
