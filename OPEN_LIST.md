# Open list

Known problems and unfinished items. Each has a quick check. Delete an item only after its check passes.

- **Automatic teams and scores are failing: the Firebase key in Netlify is not the real key.** The Super Bowl site's `FIREBASE_SERVICE_ACCOUNT` looks like the masked placeholder (20 characters ending `m" }`), seen in the job's log on 2026-12-26. Only Pete can paste the real service account key into the Super Bowl site in Netlify. Until then teams won't fill in by themselves and scores won't record on game day (the Sync ESPN button still works).
  Check: Netlify → fothsuperbowlpool → Logs → Functions → autoScores; recent runs show no "Automatic score update failed". (Or the Netlify connector's `get-request-logs` with `FunctionName = autoScores`, site id `0f7751fc-413f-4d24-af89-937e6dabc931`.)

- **Nobody has claimed a square under the new rules.** The live check only tries writes the rules should refuse. The claim itself (square + email + claim count in one save) worked on the demo copy, which doesn't apply the rules.
  Check: on the live site from a phone, claim one square; it appears. Then log in and clear it.

- **The numbers lock rule is untested.** It compiled and deployed 2026-12-26; nobody has revealed, unlocked or scored a grid on the live site. The rule tester needs Java, which isn't installed.
  Check: log in → reveal a grid → Unlock works; after a score is typed, Unlock is gone and marking a winner Paid still works.

- **"Having trouble connecting" has not been seen.** The demo copy has no real connection to drop.
  Check: on a phone, turn on airplane mode, open the site, wait 10 seconds: the notice and Try again appear; turn airplane mode off and tap Try again: the grids load.

- **Link preview not yet seen in a real Teams chat, email or text.** Each app builds its own card and may keep an old one.
  Check: paste https://fothsuperbowlpool.netlify.app into a Teams chat and a text; a card shows "Foth Super Bowl Pool" and the navy-and-gold picture.

- **Hand-typed scores and Sync ESPN not seen during a real game.** Covered by `npm test` and the demo copy only.
  Check: during the game, correct a finished quarter by hand; 10 minutes later it is unchanged.

- **The 10-square limit slows a grab; it doesn't make one impossible.** A cleared browser or private window is a new visitor, and counts don't go down when the commissioner clears a square. Same as the Packer pool, left alone there on purpose.
  Check: none needed unless someone abuses it.

- **How each person paid (Venmo, Zelle…) is public.** `paymentMethod` is saved on the square, which every visitor can read. Same as the Packer pool.
  Check: `updatePayment` in `src/App.jsx` writes `paymentMethod` to the square.

- **Any non-guest login is shown the commissioner panel** (the rules still block changes). Same as the Packer pool.
  Check: `setIsAdmin(!u.isAnonymous)` in `src/App.jsx`.
