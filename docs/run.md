# Run and verify Blackout

Use a recent macOS or Linux shell with Node.js 22.22 or later. The checkout includes `.nvmrc` and `package-lock.json`. Node 22.22.0 and npm 10.9.2 were used for local verification. The commands below assume a fresh copy of the repository.

## Test the store without a backend

```sh
npm ci
npm run verify
npm run reproduce -- order beacon
npm run reproduce -- order
npm run reproduce
npm run reproduce -- replica cache database cache
```

`verify` runs TypeScript, the unit tests and a production build. The reproduction starts its own temporary loopback server on an available port.

- `order beacon` prints the six results for a single order. Look for a `$12.99` pass, a `$25.98` duplicate charge, and a `B-417` dispatch. `order lantern` uses the other three clues.
- `order` runs all eight variations. The last line should say `48 outcomes matched · 24 fresh Sentry events per run · 8/8 orders delivered`.
- With no arguments, the runner exercises all 29 full incidents. Expect 99 HTTP checks.
- The last example replays the empty catalog, including a premature refresh. The final line should say `4 HTTP checks · 1/1 order delivered`.

For a full incident, the first argument is a campaign ID or a [custom outage name](../game/blackouts.ts). The remaining arguments are ordered service IDs. Use `--initial` as the only argument after the ID to stop at the first test.

## Play locally

After `npm ci`, run `npm start`. The Convex CLI starts a local backend without a login. It may download a binary on the first run. Once the functions are ready, it starts Vite in the same terminal. Open the **Local** address printed by Vite. Press **Ctrl+C** to stop both processes.

The table shows the default ports. If a port is busy, use the actual addresses from the terminal and `.env.local`. Use the default ports for the staging and load tests below. For separate terminals, run `npm run backend` first. Wait for the functions to load. Then run `npm run dev` in the other terminal.

The local launcher and staging command check for deployment credentials and cloud addresses in the shell and project environment files. If a check stops the demo, keep your existing configuration intact. Use a fresh copy in a shell without cloud settings.

| Address | Purpose |
| --- | --- |
| `http://127.0.0.1:5173/` | Vite development server with live editing. |
| `http://127.0.0.1:5173/#film` | A six-second intro that hands the decision to the player. |
| `http://127.0.0.1:5173/#film/demo` | The 81-second walkthrough, with transcript and chapters. |
| `http://127.0.0.1:5173/#rehearse` | Host and voter on one device, with one real seat. |
| `http://127.0.0.1:5173/#start/beacon` | Start a known order. Change `beacon` to `lantern` for the opposite clues. |
| `http://127.0.0.1:5173/echo.html` | A short recording with a playable decision and an optional solution. |
| `http://127.0.0.1:3210` | Local Convex client connection. |
| `http://127.0.0.1:3211/` | Local HTTP actions and the staged frontend. |
| `http://127.0.0.1:3211/order/beacon` | Fresh receipt and dispatch tests with Echo’s recorded decisions. |
| `http://127.0.0.1:3211/trial/replica` | A failed order with HTTP 200 and `passed: false`. |
| `http://127.0.0.1:3211/trial/replica?fix=database,cache` | A delivered order with HTTP 201. |

The dev server reads `VITE_CONVEX_URL` on startup. Restart Vite after creating or switching the local backend. If there is no compatible backend, the client offers solo play. A local link opened on another computer would refer to that computer’s own network interface.

## Check the hosted build locally

Keep the local backend running. The following commands create local test records.

```sh
npx playwright install chromium firefox webkit
npm run test:backend
npm run stage
CI=1 npm run test:staged
CI=1 npm run test:host
CI=1 npm run test:portable
```

`CI=1` selects Playwright’s Chromium. Omit it to use installed Google Chrome. The other projects use WebKit and Firefox. Browser installation is a one-time download for this Playwright version.

- `test:backend` sends simultaneous room actions, verifies seats and compares server responses with the fixture in the checkout. Restart the local watcher if it missed a change outside the Convex folder.
- `stage` verifies both local destinations before building and uploading to the local static hosting component. It checks the HTML entry points, the videos, seeking, captions and the six outcomes for every order. It compares the delivered JavaScript and CSS with the build, both compressed and plain. Open [the staged game](http://127.0.0.1:3211/), [the clip](http://127.0.0.1:3211/echo.html) or [the demo](http://127.0.0.1:3211/#demo).
- `test:staged` covers real rooms, reloads, scoreboards, the guide, accessibility, layout, offline caching and client recovery.
- `test:host` rehearses an HTTPS release locally. Chromium loads a temporary build with public-style addresses. The test intercepts requests and routes gameplay to local Convex. It reads 21 QR codes from screen pixels, including eight scans of the vote link at different sizes. It checks a two-player finish and a shared guided handoff. Two captains scan the same projector code to start separate crews. A teammate scans one captain’s code to join that crew. The organizer then starts both crews together.
- `test:portable` creates three standalone files. It opens renamed copies offline in all three engines. The tests check the guided file, the checkout intro, both orders, the playable repair clip, all 29 recordings, typed repairs, saved state, reports, named outages, license notices and attempted network connections.

### Real-time multiplayer checks

| Command | Exercise |
| --- | --- |
| `npm run test:votes` | Cast six ballots each from 64 scripted seats. Check locked votes, duplicate attempts, observers and private results. |
| `npm run test:votes -- late` | Join after the first vote and skip a later final vote. Only paired votes count for changes. |
| `npm run test:votes -- discuss` | Run a 64-seat discussion and rematch. The old ballots must disappear from the new order. |
| `npm run test:votes -- replay` | Reproduce every scripted vote replay with 64 clients. Compare the totals for both clues at each of the three stops. |
| `npm run test:votes -- groups` | Fill three independent rooms with 192 scripted voters. |
| `npm run test:votes -- auto` | Disconnect the presenter. The server must finish a 15-second-per-vote game in about 150 seconds. |
| `npm run test:lifetime -- --smoke` | Run a short version of the room lifetime test. Close the room manually and verify that all 64 seats lose access. |
| `npm run test:lifetime` | Leave the 64-seat discussion open for two real hours. Verify the original game, start a rematch and check all votes at minute 119. Wait for the scheduled expiry. Keep the local backend running throughout. |
| `npm run test:handoffs` | Start North after Echo’s mistake and Afterimage after Echo’s first successful repair. Compare two players with a viewer. |
| `npm run test:handoffs -- all` | Repeat the test from every unfinished recorded step. This creates 148 local practice rooms over about 2.5 minutes. |
| `npm run test:lineup` | Fill all eight race slots. Check the five-second countdown, separate captain and organizer controls, live scores and a rematch. |
| `npm run test:lineup -- auto` | Also let a second group start automatically after three minutes. Check that the first race’s old timer cannot launch a rematch. |
| `npm run test:crews -- group` | Release eight full crews on one countdown. Each spectator must see the same five repairs as all four players. |
| `npm run test:crews -- boards` | Start four different outages together. Each race has eight crews with the same team numbers. Check each room and spectator against its own incident. Compare all four scoreboards with the crews’ final times. This opens 164 local connections. |
| `npm run test:crews -- 24` | 24 four-seat crews, each with a spectator, against one local board. Two responders submit the same repair. Only one can win the turn. A separate client checks the latest eight active crews and the final rankings. |
| `CI=1 npm run test:relay -- 1` | Four players and a spectator rotate through reloads across three browser engines. The number is the approximate practice duration in minutes. Run after local staging. |
| `CI=1 npm run test:soak -- 6` | A temporary release build tests a real five-minute timeout and verifies recovery after a socket disconnect. Longer durations exercise repeated interruptions. |

Use the default local ports. These scripts do not accept a public game URL. If room creation hits the local rate limit, let it refill before starting another batch.

### Inspect the voters

Run `npm run backend` on the default local ports. Install the browsers as above. In a second terminal, run the following commands.

```sh
npm run stage
CI=1 npm run test:classroom
```

This runs a host and eight voters in separate browser sessions. The script sends touch and keyboard input to the game. It checks secret ballots, the clue, both votes, individual scores, shared test events, reconnections, the rematch and closure.

For a full room, run `CI=1 npm run test:classroom -- --full`. This opens **66 tabs** on the same computer, including a host and an overflow spectator. It needs more memory. Use `--report` in place of `--full` to save the paid checkout in `release/Blackout-Classroom.html`. Open the file offline. Pick a seat to compare its two votes and receipts. Use the arrow keys to move between seats.

![Choose a scripted voter on a board of 64 seats to view the corresponding game screen.](images/classroom.jpg)

The [browser driver](../tools/test-classroom.ts) creates its own local test room. It uses still graphics and a [fixed script](../tools/scripted-vote.ts) to reproduce the solo replay. The report contains screenshots of those test tabs. A regular room never records screens. This exercise measures agreement between clients on one machine. It cannot predict public network latency or how a real audience would vote.

## Offline options

In the staged or HTTPS game, open **Settings**. Select **Save** under **Play offline**. Reopen the game on the same device. You can also open `/guide.html` with that saved copy. Select **Remove** in Settings to remove that saved copy. Browser support and storage availability vary.

For a file that can launch without a prior visit, use `npm run portable`. It writes three independent files. For a first run, open `release/Blackout-Guide.html`. It shows a deterministic sample order with a small guide beside the game. The guide follows your visible choices, clues and results. It never makes a decision for you. **Why?** reveals the explanation and a speaking prompt on compact screens. **Hide guide** frees up the space. **Restart** returns to the first example.

Open `release/Blackout.html` to start at Checkout. Select **Intro** to play the short film. Open `release/Blackout-Challenge.html` to start with Echo’s ten-second repair clip. All three files include the short payment film. The 81-second walkthrough is a separate video. Each works in a current desktop browser that permits local JavaScript. Use **Open outage** to play an offline challenge by name. Moving the file or opening a private window can change access to saved browser data.

## Optional developer tools

**Echo recordings.** Configure `BLACKOUT_MODEL_URL` with an OpenAI-compatible loopback base URL, including the API version path. Set `BLACKOUT_MODEL` to the local model ID. If needed, supply `BLACKOUT_MODEL_KEY` in the shell. Run `npm run record:calls` for the nine first and final picks in `callTape.json`. Run `npm run record -- replica` for one case or `npm run record -- --custom` for the builder cases. Review the recordings in `.work/recordings/`. The shipped files are never replaced automatically.

**Daytona.** With a Daytona key already in the shell as `DAYTONA_API_KEY`, `npm run sandbox -- replica cache database cache` creates a remote sandbox and can use account credits. For the new orders use `npm run sandbox -- order beacon`. Both paths are optional. Automated tests run the bundle locally and use a simulated remote adapter. The runner requests deletion even when execution fails. Check the Daytona dashboard if the network or cleanup call fails.

## Production notes

Use a separate Convex project for a public release. The local anonymous project is for development. Once the intended production target is configured, `npm run deploy` uses the static hosting CLI to deploy the backend and the frontend. This command modifies a remote deployment. The package builds the frontend with its production Convex URL.

Open the target site from a clean browser profile. Check `/#film` and `/#film/demo`. Seek in `/film/blackout.mp4`. Start `/#rehearse` and complete one order. Join a new vote from a phone. Check `/echo.html`, `/#demo` and a shared practice run. Check the two trial paths above on the same origin. Verify that the public links use the deployed host and that a read-only viewer cannot repair a service. Keep load tests on local data.

### Privacy and access

The app has no account login. Treat the invitation as permission to join a room. A random seat credential stays in tab storage and is separate from the shared URL. A watch-only link can view the incident and its history. The server stores game state, crew choices, synthetic evidence and board entries. Crew and board records are scheduled for removal after 30 days. Vote rooms and their ballots expire after two hours. A vote code can be forwarded. It permits a new seat if space remains. The app counts browser seats and does not check a voter’s identity. A person with more than one seat could vote more than once. Use it for practice. Local preferences and best times remain in the browser until cleared. Access to a completed board does not prove a player’s real identity.

Keep `.env.local`, `.convex/`, `.work/`, test output and exported files out of the public repository. The browser needs only public service addresses. Do not put keys in variables prefixed with `VITE_`.

[Architecture](architecture.md) · [Back to Blackout](../README.md)
