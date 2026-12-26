import { getDb, parseServiceAccount } from '../../src/server/admin.js';
import { findSuperBowl, teamsFromEvent, finishedPeriodScores, scoresToWrite } from '../../src/utils/espn.js';

// Runs every 5 minutes. In the two weeks before the game it fills in the
// teams and kickoff time once ESPN lists them; on game day it copies
// finished-quarter scores into Firestore, so nobody has to press "Sync".
// Needs FIREBASE_SERVICE_ACCOUNT (the service account JSON) in Netlify env vars.

/*! Fresh upload 2026-12-26 08:45: Netlify reuses the old copy, with its old key, when this file is unchanged. */

const DATA = 'artifacts/foth-superbowl-pool/public/data';
const DAY_MS = 24 * 60 * 60 * 1000;
const STOP_AFTER_KICKOFF_MS = 8 * 60 * 60 * 1000;

export { parseServiceAccount };

export default async () => {
  try {
    const db = getDb();
    if (!db) {
      console.log('FIREBASE_SERVICE_ACCOUNT is not set; skipping automatic scores.');
      return;
    }

    const year = (await db.doc(`${DATA}/config/settings`).get()).data()?.activeYear;
    if (!year) return;
    const gameRef = db.doc(`${DATA}/years/${year}/config/game`);
    const game = (await gameRef.get()).data();
    if (!game?.date) return;

    // Game date at midnight UTC is close enough to decide whether to look at ESPN at all.
    const gameDay = new Date(`${game.date}T00:00:00Z`).getTime();
    const now = Date.now();
    if (now < gameDay - 14 * DAY_MS || now > gameDay + 2 * DAY_MS) return;

    const needsTeams = !game.top || !game.side || !game.kickoff;
    const kickoff = game.kickoff ? new Date(game.kickoff).getTime() : null;
    const gameWindow = kickoff && now > kickoff - 15 * 60 * 1000 && now < kickoff + STOP_AFTER_KICKOFF_MS;
    if (!needsTeams && !gameWindow) return;

    const found = await findSuperBowl(game.date, game.top, game.side);
    if (!found) return;

    if (needsTeams) {
      const espn = teamsFromEvent(found);
      // Never overwrite a team the commissioner already picked.
      const update = {
        ...(!game.top && espn.top ? { top: espn.top } : {}),
        ...(!game.side && espn.side ? { side: espn.side } : {}),
        ...(espn.kickoff && espn.kickoff !== game.kickoff ? { kickoff: espn.kickoff } : {})
      };
      if (Object.keys(update).length) {
        await gameRef.set(update, { merge: true });
        console.log(`Updated ${year} game:`, JSON.stringify(update));
      }
      return;
    }

    const newScores = finishedPeriodScores(found, game.top, game.side);
    if (Object.keys(newScores).length === 0) return;

    const scoresRef = db.doc(`${DATA}/years/${year}/config/scores`);
    const existing = (await scoresRef.get()).data() || {};
    // Periods the commissioner typed by hand are left alone.
    const { write, kept } = scoresToWrite(existing, newScores);
    if (kept.length) console.log(`Kept hand-typed ${year} scores for ${kept.join(', ')} (ESPN differs).`);
    if (Object.keys(write).length === 0) return;

    await scoresRef.set(write, { merge: true });
    console.log(`Updated ${year} scores:`, JSON.stringify(write));
  } catch (err) {
    console.error('Automatic score update failed:', err);
  }
};

export const config = {
  schedule: '*/5 * * * *'
};
