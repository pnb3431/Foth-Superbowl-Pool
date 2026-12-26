# Decisions

Choices Pete made about how the Super Bowl pool should work. Newest at the bottom. Before changing anything listed here, check with Pete. The Packer pool has its own list in `~/foth-packer-pools/DECISIONS.md`; several of these copy a decision made there.

1. **2026-11-07 — How the pool works.** Three grids (Grid 1 $10, Grid 2 $20, Grid 3 $20), a different set of numbers for Q1, Q2, Q3 and the Final, payouts 20/20/20/40% of what was sold, and unsold-square money rolling forward. Built on 2026-11-07; see the README for the rules. (Recorded 2026-12-26 from the README, not from Pete's words.)
2. **2026-12-26 — Bring the Packer pool's sign-up-time changes over.** Asked what to change after the Packer pool's updates, Pete was shown a "before sign-ups open" group and said "Start that group", then "Yes, go live". The group:
   - **Scores typed by hand win over ESPN** (Packer decision 19). "Use ESPN" under a score hands it back.
   - **Numbers lock once revealed** (Packer decision 16). Unlock works only until the first score is in. Here Unlock throws the numbers out and reopens sign-ups, and "Redraw" and "Hide" are gone; those details are Claude's choices, because a grid's numbers can be read by any visitor and so can't sit hidden while sign-ups are open.
   - **The page waits for real data** (Packer decision 26) instead of showing empty grids on a bad connection.
   - **One phone or computer can claim at most 10 squares per grid.** 10 is the number Pete picked for the Packer pool (decision 18); he was told it was used here and has not asked for a different one. The commissioner isn't limited.
   - **Site name, icon and link preview** (Packer decision 13). The description, the picture's wording ("Pick your squares. New numbers every quarter.") and the artwork are Claude's choices; no team or league logo is used.
   - The score job reads the Firebase key despite paste mistakes (Packer decision 25).
3. **2026-12-26 — Build the game-day list next.** "wrap up then start the before gameday list". The list Pete was shown: live score and leading square, print the board, "Your squares" remembered on the device (with family), Who Owes What, pinch-zoom for full names, and a commissioner panel that can be minimized. Left out on purpose as season-only: full standings and weekly results, the schedule date picker, the season-pot math, the weekly recap email. Venmo and PayPal auto-marking stays a next-season idea.
