# Handoff, 2026-12-26

Task: Bring the Packer pool's sign-up-time changes into the Super Bowl pool, then start the game-day list.
Outputs: Numbers lock, 10-square claim limit, hand-typed scores kept, waiting for real data, link preview, forgiving key reader; 16 tests; these four project files.
Completed: Live and on `main` (`fa1a380`); rules deployed from `~/foth-packer-pools` (`d7cb15e`); live rules check 18/18; the live page loads with no errors.
Decisions: 1–3
Open issues: Automatic scores fail until Pete pastes the real Firebase key in Netlify; no real claim under the new rules yet. See OPEN_LIST.md.
Next action: Build the game-day list (decision 3).

## Good to know

- **Live site:** https://fothsuperbowlpool.netlify.app (Netlify site id `0f7751fc-413f-4d24-af89-937e6dabc931`). It is not connected to GitHub: publish with the command in the README, and keep `--no-build`.
- **Rules live in the Packer project** (`~/foth-packer-pools/firestore.rules`, Super Bowl block at the bottom). Deploy rules first, then the site right after, when both change. Pushing the Packer project's `main` also redeploys the Packer site.
- **Keep in step:** `MAX_CLAIMS_PER_VISITOR` in `src/App.jsx` with `sbMaxClaims()` in the rules; `canUnlock` in `src/App.jsx` with `sbGameScored` in the rules.
- **Try it without touching the live pool:** `npm run demo` (in-memory database, commissioner password "demo"; rules are not applied). `window.__mockDb` in the browser console seeds data.
- **Check the live rules:** `node --env-file=.env dev/check-live-rules.mjs` (only tries writes that must be refused). `dev/read-live.mjs` reads the live state.
- For one-time loads use `getDocsFromServer`, and for listeners the `listen` helper in `src/App.jsx`; plain `onSnapshot` reports "nothing there" on a bad connection.
- `gh` isn't installed on Pete's Mac; merge locally and push.
