# Foth Super Bowl Pool

One page for the Super Bowl squares pool: people sign up on it, and once a grid is full the numbers come out on the same page.

- Three grids: Grid 1 ($10), Grid 2 ($20), Grid 3 ($20). Names and prices can be changed in the admin panel.
- Each grid gets its own numbers, with a different set for Q1, Q2, Q3 and the Final.
- Payouts are 20% / 20% / 20% / 40% of what was sold. The Final includes overtime.
- If an unsold square wins a quarter, that money rolls into the next period. If an unsold square wins the Final, the money goes to the next sold square (to the right, then down to the next row).
- Sign-ups for a grid close when its numbers are revealed. Numbers are drawn at that moment and locked; **Unlock** (which throws them out and reopens sign-ups) works only until the first score is in.
- One phone or computer can claim 10 squares per grid (`MAX_CLAIMS_PER_VISITOR` in `src/App.jsx`, `sbMaxClaims()` in the rules). The commissioner isn't limited.
- A score typed by hand is never overwritten by ESPN; "Use ESPN" under it hands it back.
- During the game a red banner shows the live score and the square that would win the period if it ended now (display only; nothing is saved).
- "Print this grid" prints the grid being viewed on one letter page.
- "Your squares" remembers people on a phone or computer (names only, in the browser).
- The commissioner panel has "Who owes what" (unpaid squares, and winners to pay with Mark paid) and can be minimized.
- After claiming, a phone or computer shows what it owes with a pay code. A Venmo or PayPal payment carrying the code marks the squares paid by itself; others wait in the commissioner's Payments window. Setup: `dev/gmail-watcher/SETUP.md`.
- The page waits for real data ("Super Bowl Pool Loading...", then "Having trouble connecting" with Try again after 10 seconds) instead of showing empty grids on a bad connection.
- ESPN fills in the teams and kickoff time once the conference championships are over, and fills in scores every 5 minutes during the game. You can still pick teams or type scores yourself.

It uses the same Firebase project and commissioner login as the Packer pool (`~/foth-packer-pools`). Its data is kept separately under `artifacts/foth-superbowl-pool`.

## Try it locally

```bash
npm install
npm run demo   # http://localhost:5174, with a fake in-memory database. Commissioner password: "demo"
npm run dev    # the real Firebase project
npm test       # payout math, payment matching, score protection, the key reader, plus ESPN parsing against last year's real Super Bowl
```

## Publishing an update

The site is linked to GitHub, and Netlify builds it automatically. All work is pushed to `dev`; merging `dev` into `main` and pushing `main` updates the live site:

```bash
git switch main && git merge --ff-only refs/heads/dev && git push origin main && git switch dev
```

When the rules change too, deploy the rules first (from `~/foth-packer-pools`), then publish the site right after: the claim limit needs both.

## Going live (one time)

1. **Security rules.** Both sites share one rules file, which lives in `~/foth-packer-pools/firestore.rules`. The Super Bowl block is already added there. Deploy it from that folder with `npx firebase-tools deploy --only firestore:rules`.
2. **Netlify.** Create a new site from this folder. Copy the same `VITE_FIREBASE_*` variables from the Packer pool site. For automatic teams and scores, also add `FIREBASE_SERVICE_ACCOUNT`.
3. **Open the live site and log in as the commissioner once.** This creates the three grids. Until you do, nobody can claim a square.
4. In the admin panel, enter your Venmo, PayPal and Zelle details. They're separate from the Packer pool's.
