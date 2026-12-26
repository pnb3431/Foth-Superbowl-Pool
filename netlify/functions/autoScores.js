import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { findSuperBowl, teamsFromEvent, finishedPeriodScores, scoresToWrite } from '../../src/utils/espn.js';

// Runs every 5 minutes. In the two weeks before the game it fills in the
// teams and kickoff time once ESPN lists them; on game day it copies
// finished-quarter scores into Firestore, so nobody has to press "Sync".
// Needs FIREBASE_SERVICE_ACCOUNT (the service account JSON) in Netlify env vars.

/*! Fresh upload 2026-12-26: Netlify reuses the old copy, with its old key, when this file is unchanged. */

const DATA = 'artifacts/foth-superbowl-pool/public/data';
const DAY_MS = 24 * 60 * 60 * 1000;
const STOP_AFTER_KICKOFF_MS = 8 * 60 * 60 * 1000;

// Real line breaks inside quoted text (e.g. the private key's "\n"s turned into
// actual new lines when pasted) aren't allowed in JSON; turn them back into \n.
function escapeNewlinesInStrings(text) {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString && ch === '\\') { out += ch + (text[++i] ?? ''); continue; }
    if (ch === '"') inString = !inString;
    if (inString && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      out += '\\n';
      continue;
    }
    out += ch;
  }
  return out;
}

// The first complete { ... } in the text (braces inside quotes don't count), or null.
function firstObject(text) {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

// What the value looks like, for the error log, without any of its content.
function describeShape(text) {
  return [
    `${text.length} characters`,
    `starts with ${JSON.stringify(text[0] ?? '')}, ends with ${JSON.stringify(text[text.length - 1] ?? '')}`,
    `${(text.match(/\n/g) || []).length} line breaks`,
    text.includes('private_key') ? 'has private_key' : 'no private_key',
    text.includes('client_email') ? 'has client_email' : 'no client_email'
  ].join('; ');
}

// Reads the service account JSON from the env var. Accepts the usual paste
// mistakes: missing outer { } braces, surrounding quotes, base64 encoding, or
// line breaks inside the private key. Never logs the value itself.
export function parseServiceAccount(raw) {
  let text = String(raw).trim();
  if (!text.startsWith('{') && !text.startsWith('"')) {
    const decoded = Buffer.from(text, 'base64').toString('utf8').trim();
    if (decoded.startsWith('{')) text = decoded;
  }
  if (text.startsWith("'") && text.endsWith("'")) text = text.slice(1, -1).trim();
  const bases = [text, escapeNewlinesInStrings(text)];
  const wrapped = bases.flatMap(t => [t, `{${t}}`, `{${t.replace(/,\s*$/, '')}}`]);
  // Also try each form cut down to its first complete { ... }, so stray
  // characters after the closing brace (e.g. an extra " }) don't matter.
  const attempts = [...wrapped, ...wrapped.map(firstObject).filter(Boolean)];
  for (const attempt of attempts) {
    try {
      let parsed = JSON.parse(attempt);
      // The whole file pasted as one quoted JSON string.
      if (typeof parsed === 'string') parsed = JSON.parse(parsed);
      if (parsed?.private_key && parsed?.client_email) return parsed;
    } catch { /* try the next form */ }
  }
  throw new Error(`FIREBASE_SERVICE_ACCOUNT is not a readable service account (${describeShape(text)}). In Netlify, paste the whole downloaded JSON file, including the outer { } braces.`);
}

function getDb() {
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccount) return null;
  if (!getApps().length) initializeApp({ credential: cert(parseServiceAccount(serviceAccount)) });
  return getFirestore();
}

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
