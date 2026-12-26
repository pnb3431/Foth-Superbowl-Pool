// Server-side database access for the Netlify functions (automatic scores and payments).
// Needs FIREBASE_SERVICE_ACCOUNT (the service account JSON) in Netlify env vars.
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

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

/** The database, or null when the key isn't set. */
export function getDb() {
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccount) return null;
  if (!getApps().length) initializeApp({ credential: cert(parseServiceAccount(serviceAccount)) });
  return getFirestore();
}
