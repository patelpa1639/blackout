# Field guide to Port Meridian

One order costs $12.99. Get **one payment**, **one packed item** and **one dispatch ticket**. You can play alone, host a vote or run a five-minute repair with a crew. All orders are fictional.

[First call](#make-the-call) · [Host a vote](#host-a-vote) · [One-device rehearsal](#try-both-roles) · [Five-minute game](#run-a-full-incident) · [Controls](#controls)

## Make the call

For help at each step, open **How to play** on the first screen. Select **Play with a guide**. You can also open `/guide.html` directly. The guide follows your choices on a practice order. On a small screen, select **Why?** for more detail. Select **Exit guide** when you want to try a new order on your own.

![A practice round explains why the payment record changes the choice.](images/guide.jpg)

1. Choose **Find the receipt** or **Charge again**. Your first guess is free. You can also press **A** or **B**.
2. Read the new clue. Make the same choice again or switch. This answer counts.
3. Compare both receipts. Look at Echo’s final answer. The AI made its picks in a recording before you played.
4. Continue to **Market** and **Docks**. The game uses the working fix to move the order on, even if you missed it. Your score keeps the mistake.
5. Select **Watch delivery** for a replay. Select **Play the flip side** for the same problems with three new clues. Finish it to unlock **Compare orders**.

6. Check your combined score against Echo across all six calls. Select **Share results** to send a challenge. The link starts the first order without your answers. Your friend can then select **Play the flip side**. Select **New order** for a fresh game.

### Try one example

Open `/#start/beacon`. You have one symptom and two possible causes. In this example the player starts with **Charge again**.

![Choose a response to a frozen payment on the opening screen.](images/checkout.jpg)

The ledger, a record of payments, shows one charge. The attempt is closed. Nothing is pending. You can still change your answer.

![The new clue reports one payment. The first pick is B.](images/clue.jpg)

Select **Find the receipt**. A returns the original receipt. B would create a second payment. In `/#start/lantern` the same screen freeze hides a closed attempt with **no** charge. The two answers trade places.

![The two copies show $12.99 paid once and $25.98 paid twice.](images/receipts.jpg)

Select **Replay votes**. Each dot represents a vote. Drag the slider to see the 27 switches to A and the six switches back to B. The solo example uses 64 scripted voters. Live games use your room’s votes.

![Halfway through a vote replay, two groups of lights cross in opposite directions.](images/switches.jpg)

**What if?** changes the clue without changing your score. Try **Reuse the original payment ID** at checkout. This test store can return a receipt it already has. It rejects a repeat of a closed unpaid attempt. Those are rules of the simulation. A frozen checkout alone is never proof that a payment failed.

### Try seven taps

1. Open **What if?** at Checkout. Select **Try rapid taps**.
2. Select **Paid already**. Select **7 at once**. Both test stores receive the same seven taps.
3. Look at the bills. One store reuses the first payment ID for every tap. The total stays at **$12.99**. The other gets seven new IDs. The total reaches **$103.92**.
4. Select **Closed unpaid**. The same seven taps now produce zero charges on the left and seven on the right.
5. Open **Inspect the payments**. Compare the IDs and responses. Select **Reset taps** to try one tap at a time. Your score stays the same.

![Seven extra taps leave one bill at $12.99 and raise the other to $103.92.](images/taps.jpg)

### Read the evidence

- **Inspect tests** shows each request, its reply and the error for the failed fix. Open Echo’s tab to see the model, its words and the input it received.
- **Share this order** opens a scorecard and a written debrief after the third stop. In the standalone game choose **Save results**. A challenge link starts a fresh run of the same order.
- **Verify** runs the six tests again. Select **Rerun 6 tests**. The test file has no room, voter or score data. Save the debrief separately if you want your own decisions.

## Host a vote

Open the [five-minute host guide](host.md) for prompts and a suggested pace.

1. Select **Host a vote** on the shared screen. Pick **Discuss** for control of each step. For automatic play, pick a 15, 30 or 60 second voting window.
2. Select **Create vote room**. Share the voting link. On the hosted game, voters can scan the QR code or use **Join a vote** with the six-character code. For a local test use **Open voting tab** on the same computer.
3. After someone joins, select **Start voting**. Each light represents a seat. It shows participation. A and B counts stay hidden.
4. In Discuss mode, let everyone vote. Select **Show clue**. Ask the question on screen before selecting **Open final vote**.
5. After the second vote, select **Test both fixes**. Compare the first and final bars. Ask which evidence mattered. Go to the next stop.
6. At the end, open **Room results** for the group debrief. Voters can save their personal results. **Play the flip side** keeps the code and seats. Save any reports you need before starting the next order.

**Scoring.** The room earns a point for a correct majority of final votes. A tie earns no point. A late voter can still answer an open question. Only a seat that answered both times can count as a switch or an improvement. A vote locks on selection.

**Leaving.** The host controls belong to the original tab. Return to **Host a vote** in that tab to resume. Timed voting can continue without the host. Discuss needs the host to advance. The room expires two hours after creation. Use **Close and clear votes** to end it early.

## Try both roles

Select **Host a vote**, then **Rehearse both roles**. The direct link `/#rehearse` opens a **Start rehearsal** button. You get a real host view and a single voter on one device. Follow the instruction at the top. A narrow display switches between roles. There is no voting timer.

![Host beside a voter. Both show the same receipts. Only the voter has a personal pick.](images/rehearsal.jpg)

## Run a full incident

Choose **All modes** from the opening. The rest of this guide covers the larger city game.

A red building marks the service where a customer stopped. Amber marks a related problem. A question mark means nobody on your crew has opened that service yet. You can select the buildings or use **All services**.

### First run

Select **Start incident**. The Payments report shows what changed in release 2.8. Open **Order trace** to read the test store’s reply. Return to Payments and choose the repair. The order runs again.

The clock counts decision time. Each ineffective repair costs 30 seconds. Testing time is free. A useful repair can reduce the number of faults even when the order still fails. The sales counter models $10,000 per minute. **Practice** gives you ten ineffective repairs and no deadline.

### A one-minute demonstration

| Where | What to do | What to notice |
| --- | --- | --- |
| Home | Open **Guided demo**. | The catalog returns HTTP 200. Its inventory count is wrong. |
| Afterimage | Open **Order trace**. | The catalog returns zero. The shopper never reaches Payments. |
| Map | Select **Database**. | The main database has 12,402 items. Its read replica, a copy for serving queries, has zero. |
| Guide | Advance to **Read from primary**. Select **Take over here**. | Fixing the source left the cached copy unchanged. |
| Practice | Inspect Cache. Select **Refresh cache**. | The payment clears. The dispatch service returns ticket B-417. |
| Results | Select **Compare repairs**. | Your attempt appears beside the rest of Echo’s recorded run. |

For a second demonstration, choose **Race Echo** and **Play Echo’s mistake**. This opens North right after Echo refreshed the wrong data. The direct link ends in `#demo/north?step=2`. Step numbers in links start at zero. Select **Take over here**. In North, the crew must also get dispatch working.

For a short introduction first, open `/echo.html` or select **Watch the 10-second mistake** under **Race Echo** on the web. Select **Watch**. At the pause, **Play Echo’s mistake** goes to the same guide. **Show the fix** reveals one solution. The transcript also keeps the answer hidden until you request it. Skip the video at any time by selecting **Play Echo’s mistake**.

In any guided replay, select the incident title to browse the six campaign incidents and 23 named outages. Each recording lists the number of decisions and the original score time. These times include penalties. The 20-second head start applies only to a race. Select a recording to start at its first test, paused. This also works in the offline file.

On the web, use **Share this step** in the guide to pause it and copy the link. A recipient starts at the same decision. The link opens a separate guide. It does not reserve a seat. **Take over here** starts a private practice run in the browser, even offline.

## Take over a mistake together

1. Open the guide at an unfinished step. Select **Play together**. On small screens, look for the two-person button beside **Take over here**.
2. Select **Open crew room**. The ready room shows the guide step and the test number. An inspection advances the guide step. Only a repair adds another test.
3. Share **Join crew** with a teammate. Use **Watch only** for a viewer. Wait for your teammate to join. Select **Start together**.
4. Split the work. In North at step 3, one player can switch the inventory source. A teammate can refresh the cache. Then restart the workers.
5. Select **Compare repairs**. Everyone can compare the same attempt with Echo’s remaining moves. Select an Echo repair to see it in a new tab. Select **Back to guide** to revisit the original step.

Practice has no timer. It uses a separate room and does not change anyone’s best time or leaderboard position.

![North at step 3. Echo has refreshed an empty catalog. Continue the recording, take over or invite a crew.](images/takeover.jpg)

## Check Echo’s decision

Open **Recorded Echo** on a guided run. **What Echo saw** shows the test before the selected move. Expand the report count to see which services Echo had inspected. Select **View model input** to read or save the reconstructed data in JSON, a text format for structured data.

In North at decision 2, the Cache report already told Echo to fix the source. The Database report was still closed. Select **Try from test 1** to act before the mistake. Starting from test 1 lets you beat Echo by two repairs. **Take over here** on the main guide starts after the move, on test 2. You can still beat Echo by one.

## Play as a team

1. Select **Play together**. Pick an incident and mode.
2. Send the **Join crew** invitation to up to three teammates. On a local server, open it in another tab on the same computer. On a public host, a phone can scan the on-screen QR code.
3. Select **Watch only** for an audience. This link has a separate address. Observers can read reports and follow the crew without taking a seat.
4. Teammates can mark themselves ready. The host selects **Start together**. The clock starts after the first test returns.
5. Inspect a service. Select **Check**, **On it** or **Hold**. Select a teammate’s message to open that service. A new test clears old signals.

A refresh in the same browser tab normally restores the seat. Keep that tab and its room address. A disconnected tab cannot submit a repair. The other players can continue. A full room admits additional visitors as spectators.

## Host a race

**For a group start**

1. Open **Break the city**. Pick the faults. Enable **Start crews together**. Select **Create group race**.
2. Keep this tab open to control the countdown. Select **Open live race board** to project the lineup in a second tab.
3. Send the challenge link to one captain per crew. Each captain selects **Enter race**, then shares the ready room link with teammates. You can also enter a crew in the organizer tab.
4. Select **Start 5s countdown**. Up to eight crews run their first order together. Each crew’s clock starts when its own result arrives.

The first entry also starts a three-minute timer. If the organizer leaves, the group still starts. Entries close during the final five seconds or when the group fills. After the start, new entrants and rematches can compete on the same board.

![Eight crews waiting for the same first order in a local Willow race. The organizer has left and the automatic countdown shows three seconds.](images/countdown.jpg)

**For separate starts**

1. Select **Break the city**. Pick the faults and select **Create challenge**. For the shared daily case, open **Daily outage** and select **Standings**.
2. Select **Open live race board**. Put that tab on a shared display. On a public deployment, one person per crew can scan the code. For a local demonstration, choose **Play challenge**.
3. Each crew can start alone or use **Play together** to invite teammates. Crews can wait in their own ready rooms. Each clock starts with that crew’s first completed test.

The board shows progress through the four order checks. A red cross marks the first failed check. The clock pauses during tests. A penalty adds time to the result and reduces time left. A crew enters the rankings only after dispatch confirms its order. **Copy board link** shares the audience view. **Copy challenge link** shares the playable case.

![Eight crews in progress and eight verified finishes from a local 16-crew exercise](images/board.jpg)

## Train or compete

- **Choose incident** offers six campaign incidents in timed, practice or Echo mode.
- **Race Echo** replays a recorded AI run. The guide advances at reading speed. A race uses the recorded decision times and gives you 20 seconds before Echo starts.
- **Break the city** opens the builder. Pick or shuffle faults. A preview shows where the test stops. **Create challenge** shares a fresh board. The offline file uses outage names in place of live links.
- **Daily outage** picks one shared mystery at midnight UTC. Each entry creates a separate city and crew number. The board shows the eight fastest successful crews. A tied time goes to the earlier crew number.
- **Challenge** on an eligible timed win creates a fresh attempt against the original result. **Replay** reviews inspections and tests. **Practice from here** lets you change a decision without changing anyone’s score.
- **Incident report** explains causes and the repair sequence. Save the Markdown report for a debrief. Share the PNG scorecard when you want to keep the solution private.

## Retry a missed repair

At the end of a run, select **Report**. If a repair failed to clear a fault, **Next time** shows a retry button. Its number is the test immediately before the mistake. The **Decision log** has a separate retry button for each later miss.

For example, in Afterimage, choose **Refresh cache** first. The cache copies zero again. Fix Database and refresh Cache to finish. Select **Report**, then **Retry from test 1**. Repair Database before Cache this time. Open **Compare repairs** to see which action you saved. **Previous results** takes you back to the first run. Your original score stays on record.

The comparison also explains unnecessary repairs. In the North guide, Echo switches routes even though the store entrance already works. Select **Switch route** in Echo’s column. The guide opens at that decision. Open **Recorded Echo** to read the evidence the model had when it chose the repair.

## Share a scorecard

After a single order, select **Share this order**. After the rematch, select **Share results**. Choose **Both orders** for the six-call score. Select **Add a playable QR code** to put a challenge on the card. The code opens the first order with no previous answers. To send just the second order, select **This order** and add the code again.

For the longer game, open **Incident report** on the results screen. Select **Scorecard**. Save the image. It leaves out the repair sequence and private invitation. If the city image is unavailable, the game draws a dispatch ticket from the same result.

On the HTTPS site you can select **Add a playable QR code**. The code on a guided run opens the same decision. A regular incident or a custom puzzle opens a fresh case. These links do not join a crew or add someone to an existing leaderboard. For a timed competition, share the board link instead.

## Send a decision to a teammate

In a completed shared game, select **Replay**. Move the slider to the inspection or repair you want to discuss. Select **Share replay**. The link starts on that event. The recipient can review the full history, so use a challenge link instead if they still need to solve the case.

The recipient can select **Practice from here** to make a separate attempt. After the attempt, **Previous results** returns to the shared replay. A replay link expires with its original room.

## Controls

For the three-stop order use **A** or **1** and **B** or **2**. The table covers the full incident.

| Control | Effect |
| --- | --- |
| `1` through `5` | Inspect Gateway, Payments, Database, Workers or Cache, in that order. In the builder these keys switch faults. |
| `Enter` | Activate the focused control. A number shortcut moves focus to the corresponding repair. |
| `V` | Open the command channel. Type a command or use speech where available. Review the proposed action before confirming. |
| `?` | Open the guide during regular play. |
| `Esc` | Close a dialog, leave a selection or return from replay. |
| **Settings** | Switch off motion, turn off shortcuts or choose the still image of the city. |

Sound is optional. Voice input uses the browser’s speech service and can send audio to its provider. Blackout does not record the audio. In the standalone file the command channel accepts text only.

[Back to Blackout](../README.md) · [Follow the order in code](architecture.md)
