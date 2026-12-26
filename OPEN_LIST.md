# Open list

Known problems and unfinished items. Each has a quick check. Delete an item only after its check passes.

- **Automatic teams and scores haven't been seen working.** The real Firebase key went into the Super Bowl site in Netlify on 2026-12-26 and the payment receiver, which uses the same key, reached the database. The score job only does anything in the two weeks before the game, so it hasn't been seen to work.
  Check: within two weeks of the game, the teams fill in by themselves; or Netlify → fothsuperbowlpool → Logs → Functions → autoScores shows no "Automatic score update failed".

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

## Automatic payment tracking (live 2026-12-26, not switched on)

- **Switched on 2026-12-26, but no real payment has gone through it.** Pete installed the Gmail watcher and ran `setup`; its two labels (`Pool-Seen`, `Pool-Could-Not-Read`) now exist in his Gmail, so it ran in the right account with its settings. There were no Venmo or PayPal emails in the last 3 days, so it has sent the site nothing yet. The site side was checked live the same day (password, database).
  Check: step 3 of `dev/gmail-watcher/SETUP.md` (a real payment with the code turns a test square Paid, and its email gets the label `Pool-Seen`).

- **The pay screen and Payments window haven't been seen on the live site.** They need a real claim and Pete's login. Checked live: the page loads with no errors, and a visitor can't read or add payments (rules check 20/20).
  Check: claim a square on the live site from a phone: "You owe" appears with a code. Log in: Payments opens and says no payments yet.

- **Never run against real email or the real database.** The matching and the email reading are covered by `npm test` using the wording of real Venmo and PayPal emails from Pete's Gmail; both screens were used on the demo copy with made-up payments. The receiver was only run as far as its password check.
  Check: step 3 of `dev/gmail-watcher/SETUP.md` (a real payment with the code turns a test square Paid).

- **The watcher's "really from Venmo/PayPal" test is a guess at Gmail's wording.** It needs `dkim=pass` and the sender's domain in Gmail's authentication line. If that's wrong, every email lands under the Gmail label `Pool-Could-Not-Read` and nothing is marked.
  Check: after the first real payment, the email has the label `Pool-Seen`.

- **The Venmo button hasn't been seen filling in a payment on a phone.** Opened in a browser on 2026-12-26, the button's exact link showed Venmo's "Sign in to pay Peter Bailen $20.00" with the code as the note. On Pete's own phone the button opened Venmo and showed nothing, which fits Venmo not letting him pay himself (not confirmed).
  Check: someone else taps "Pay with Venmo" on their phone: Venmo opens on a payment to Pete with the amount and code filled in.

- **Pete's test square is still on Grid 1** (one square, unpaid, claimed 2026-12-26).
  Check: log in → tap it → Remove from square, once testing is done.

- **A household on two phones sees two totals.** Each phone shows what it claimed, with the same code. Either total, or both together, is matched.
  Check: none needed unless it confuses someone.

- **Squares the commissioner enters have no pay screen**, and neither does a phone whose browser data was cleared. Those payments come in without a code and wait under "Needs your OK" when the Venmo or PayPal name is the name on the square.
  Check: none needed.

## Game-day features (live since 2026-12-26, `4233ebc`)

- **Live score not seen against a real game.** Checked on the demo copy with a faked in-progress game (banner, red square, red numbers, "Leading" in Your squares). The real thing can't be seen until kickoff; a Packers or playoff game can't stand in because the site only looks up the Super Bowl's date and teams.
  Check: during the game, the red banner shows the running score, and the red square matches the last digits of the score in the row and column for the period being played.

- **Print not tried on a real printer or phone.** Printing the demo page to PDF from desktop Chrome gave one letter page with only the print sheet; with sample names the sheet was 9.2 inches tall (10.2 available). iPhone Safari and Android print dialogs are untested.
  Check: press "Print this grid" on a computer and a phone; the preview is one page with every name readable.

- **Who Owes What and Minimize not used with Pete's login.** On the demo copy the totals matched a hand tally ($930 owed across three grids, $600 to winners), Mark paid and Undo changed the grid's paid record, and Minimize left one bar.
  Check: log in → Who owes what; "Owed to you" lists the people whose squares show unpaid, and after a period is scored the winner appears under "You owe". Mark one paid, reopen: they are gone, and the grid's winners list shows Paid.

- **Zoom-in names checked by faking the zoom level in desktop Chrome**, not by pinching on a phone. Long names are cut off after four lines.
  Check: on a phone, pinch in on the board; initials turn into names.

- **People are matched by name** in Your squares, the finder and Who Owes What (emails are private). Two people with the same name are merged; a misspelled square is a separate person. Same as the Packer pool.
  Check: none needed unless it bites; fix a spelling from the square's window while logged in.

- **The 10-square limit slows a grab; it doesn't make one impossible.** A cleared browser or private window is a new visitor, and counts don't go down when the commissioner clears a square. Same as the Packer pool, left alone there on purpose.
  Check: none needed unless someone abuses it.

- **How each person paid (Venmo, Zelle…) is public.** `paymentMethod` is saved on the square, which every visitor can read. Same as the Packer pool.
  Check: `updatePayment` in `src/App.jsx` writes `paymentMethod` to the square.

- **Any non-guest login is shown the commissioner panel** (the rules still block changes). Same as the Packer pool.
  Check: `setIsAdmin(!u.isAnonymous)` in `src/App.jsx`.
