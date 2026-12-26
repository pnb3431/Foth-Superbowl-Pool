# Handoff, 2026-12-26

Task: Add the automatic payment tracking planned for the Packer pools to the Super Bowl pool.
Outputs: Live and on `main`: pay screen with a code after claiming, the payment receiver, matching, the commissioner's Payments window, the commissioner-only payments rule (Packer project `525dd83`); the Gmail watcher script and its setup steps are in `dev/gmail-watcher/`; 41 tests.
Completed: `npm test` 41/41, lint clean. Demo copy at phone and desktop size: claiming showed "You owe $40" with a code and filled-in pay links, then "You're all paid"; Mark paid and Done in Payments saved what they should. Live: page loads with no errors, rules check 20/20 (a visitor can't read or add payments), the receiver answers and refuses without its password.
Decisions: 1–4
Open issues: Not switched on. The Gmail-to-site password is set in Netlify and works on the live receiver. Still needed from Pete: the real Firebase key in Netlify (the stored value is a 20-character masked placeholder; the live receiver reports it), then a republish, and the Gmail watcher installed. Never run against real email or the real database. See OPEN_LIST.md.
Next action: Once Pete has pasted the Firebase key, republish and run the receiver check in OPEN_LIST.md; then walk him through the Gmail script in `dev/gmail-watcher/SETUP.md` and watch a real payment mark a test square.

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
- **Where the payment logic is:** `src/utils/payments.js` (codes, tabs, `decidePayment`), `src/server/recordPayment.js` (what the receiver saves), `netlify/functions/payment.js` (the address the watcher posts to, `/api/payment`), `dev/gmail-watcher/Code.gs` (runs in Pete's Gmail; its reading functions are tested by loading the file in `tests/payments.test.js`).
- **Payments are stored outside the public data**, at `artifacts/foth-superbowl-pool/private/data/years/{year}/payments`. The demo copy has no receiver: seed a payment with `window.__mockDb.set(path, {...})` using the fields `recordPayment` writes.
- **The pay screen's record** of what a device claimed is in the browser under `fothSuperBowlPool.claims`.
- **Setting a Netlify variable from here:** `npx netlify-cli env:set NAME value --force --site <id>` with no `--scope` or `--secret` (with either, it printed nothing and saved nothing). Functions only pick up a changed variable after a publish.
- **`pool-secret.local`** in the project folder holds the Gmail-to-site password (ignored by git). Never print it.
- **To see whether a Netlify variable really changed** without showing its value: `npx netlify-cli api getEnvVar --data '{"account_id":"…","site_id":"…","key":"NAME"}'` and read only `updated_at`, `is_secret` and the value's length. `env:get` and `env:list` print values.
