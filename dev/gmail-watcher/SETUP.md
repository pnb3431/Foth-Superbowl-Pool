# Turning on automatic payment tracking

Three things have to be in place. Until all three are, nothing breaks: the pay screen still shows the total and code, and the Paid buttons work as before.

## 1. Netlify (the pool site)

- `PAYMENT_HOOK_SECRET`: done 2026-12-26. It is the password between your Gmail and the site. Your copy is in `pool-secret.local` in the project folder (private, not on GitHub); the last line is the password.
- `FIREBASE_SERVICE_ACCOUNT`: **still needed.** What's stored in Netlify is a 20-character masked placeholder, not the key, so the site can't write to the database (automatic scores have the same problem). To fix:
  1. Firebase console → foth-packer-pools → gear icon → Project settings → Service accounts → **Generate new private key**. A file downloads.
  2. Open the file in TextEdit, select all, copy.
  3. Netlify → fothsuperbowlpool → Project configuration → Environment variables → `FIREBASE_SERVICE_ACCOUNT` → edit → paste over the old value → save.
  4. Publish the site again (the command is in the README, or ask Claude).
  Check it worked: ask Claude to "test the payment receiver"; it should answer "ignored" instead of an error.

## 2. The Gmail watcher

1. Signed in to the Gmail that gets the Venmo and PayPal emails, open https://script.google.com and press **New project**. Name it "Pool payments".
2. Delete what's in the editor and paste in everything from `Code.gs` (in this folder).
3. Gear icon (Project Settings) → **Script Properties** → add two:
   - `POOL_URL` = `https://fothsuperbowlpool.netlify.app/api/payment`
   - `POOL_SECRET` = the password on the last line of `pool-secret.local`
4. Back in the editor, choose **setup** in the function menu and press **Run**. Google asks for permission to read Gmail and connect to an outside site: allow it. (It will say the app isn't verified; that's because it is your own script. Advanced → Go to Pool payments.)

From then on it checks every 5 minutes. It only looks at "paid you" emails from Venmo and "sent you" emails from PayPal from the last 3 days, and sends the site only the name, amount, note and transaction ID. Emails it has handled get the Gmail label `Pool-Seen`; ones it couldn't read get `Pool-Could-Not-Read`.

To turn it off: script.google.com → the project → Triggers (clock icon) → delete the trigger.

## 3. Try it with real money

1. On the live site, from a phone, claim one square. The pay screen shows what you owe and a code.
2. Have someone (or a second account) pay that amount with the Venmo button. Within about 5 minutes the square should turn Paid and the screen should say "You're all paid".
3. Repeat with PayPal, pasting the code in the note.
4. Send one payment with no code: log in → Payments; it should be waiting under "Needs your OK".
5. Clear the test square when done.

If a payment doesn't show up: script.google.com → the project → Executions shows each run and any error.
