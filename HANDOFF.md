# Handoff, 2026-12-26

Task: Bring the Packer pool's sign-up-time changes into the Super Bowl pool, then build the game-day list.
Outputs: Live: numbers lock, 10-square claim limit, hand-typed scores kept, waiting for real data, link preview, live score and leading square, print, Your squares, Who Owes What, zoom names, minimize. Built, not live: a fix for the broken PayPal button (branch `fix/paypal-link`); 23 tests.
Completed: Everything above is live and on `main` (`4233ebc`); live rules check 18/18; the live page loads with no errors and shows "Print this grid". Game-day features were checked on the demo copy only.
Decisions: 1–3
Open issues: The live PayPal button opens a broken link until `fix/paypal-link` is published; automatic scores fail until Pete pastes the real Firebase key in Netlify; no real claim under the new rules yet. See OPEN_LIST.md.
Next action: Ask Pete whether to publish `fix/paypal-link` (merge to `main`, then the README's publish command; no rules change).

## Good to know

- **Live site:** https://fothsuperbowlpool.netlify.app (Netlify site id `0f7751fc-413f-4d24-af89-937e6dabc931`). It is not connected to GitHub: publish with the command in the README, and keep `--no-build`.
- **Rules live in the Packer project** (`~/foth-packer-pools/firestore.rules`, Super Bowl block at the bottom). Deploy rules first, then the site right after, when both change. Pushing the Packer project's `main` also redeploys the Packer site.
- **Keep in step:** `MAX_CLAIMS_PER_VISITOR` in `src/App.jsx` with `sbMaxClaims()` in the rules; `canUnlock` in `src/App.jsx` with `sbGameScored` in the rules.
- **Try it without touching the live pool:** `npm run demo` (in-memory database, commissioner password "demo"; rules are not applied). `window.__mockDb.set(path, data)` in the browser console seeds data.
- **To fake a game in progress on the demo copy:** replace `window.fetch` in the console so ESPN addresses return a scoreboard with the two teams and `status.type.state: 'in'`, then set the game's date to today (the live check only runs near game day and restarts when the date changes).
- **To check zoom-in names without a phone:** at phone width, override `visualViewport.scale` to 2 and fire its `resize` event.
- **To print-check without a printer:** headless Chrome, `--headless=new --no-pdf-header-footer --virtual-time-budget=6000 --print-to-pdf=out.pdf http://localhost:5174/`.
- **Printing:** `PrintSheet` is its own layout and does not reuse `SquareGrid`; a change to what the board shows has to be made in both.
- **Where the game-day logic is:** `livePeriod`, `findLiveLeader`, `buildPeople` and `computeOwed` in `src/utils/pool.js`; `src/hooks/useLiveGame.js` asks ESPN every 20 seconds during the game.
- **Check the live rules:** `node --env-file=.env dev/check-live-rules.mjs` (only tries writes that must be refused). `dev/read-live.mjs` reads the live state.
- For one-time loads use `getDocsFromServer`, and for listeners the `listen` helper in `src/App.jsx`; plain `onSnapshot` reports "nothing there" on a bad connection.
- `gh` isn't installed on Pete's Mac; merge locally and push.
