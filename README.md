# Blackout

Run a five-minute incident drill. Inspect the city, identify the failing service and choose a response. An unsuccessful response costs 30 seconds. Loss is a simulated $10,000 per minute, including penalties.

## Local play

Use Node 22.17 or later. Run `npm ci`, then `npm run backend`. Wait until Convex writes the local environment file. In another terminal run `npm run dev`. Open the Vite address. Copy a room link into a second tab to play together on this computer. Anyone with that link and backend access can act. Refresh to reconnect. Go to the root URL for the incident menu.

## Verification

- `npm test` checks the game rules and a standalone HTTP checkout reproduction. Release 2.8 sends the wrong field. Release 2.7 restores the expected field.
- `npm run smoke` uses installed Chrome with both local servers running on default ports. It tests all three drills and shared actions.
- `npm run build` builds the client against the configured Convex URL. A local URL only works on this machine.
- Optional `npm run sandbox` runs the same checkout reproduction in Daytona with a shell-only DAYTONA_API_KEY. This creates a remote sandbox and may consume credits. The script requests deletion on exit.

The city is an isometric canvas. The game uses simulated service state. The checkout reproduction is separate from the game. Before public release, connect the probe to incident resolution, add usage limits and room expiry, and configure a hosted backend.
