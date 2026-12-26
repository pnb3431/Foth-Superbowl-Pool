// Pool payment watcher. Runs inside the commissioner's own Gmail (Google Apps Script).
// Every 5 minutes it looks for new "paid you" emails from Venmo and "sent you" emails
// from PayPal, and passes only the name, amount, note and transaction ID to the pool
// site. It never sends the email itself, and it only reads those two kinds of email.
// Setup steps: dev/gmail-watcher/SETUP.md

var SEEN_LABEL = 'Pool-Seen';
var UNREADABLE_LABEL = 'Pool-Could-Not-Read';
var QUERY = '{(from:venmo@venmo.com subject:"paid you") (from:service@paypal.com subject:"sent you")} newer_than:3d -label:Pool-Seen -label:Pool-Could-Not-Read';

// ---- Reading an email (plain functions, checked by the project's tests) ----

function tidy(text) {
  return String(text || '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')   // [words](link) -> words
    .replace(/<?https?:\/\/\S+/g, ' ')          // bare links
    .replace(/[|*#_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toAmount(text) {
  var n = parseFloat(String(text).replace(/[\s,]/g, ''));
  return isFinite(n) ? n : null;
}

// Returns { source, name, amount, note, code, txnId }, or null when it isn't a payment to you.
function parsePaymentEmail(from, subject, body) {
  var text = tidy(body);
  var subj = String(subject || '').replace(/\s+/g, ' ').trim();
  var codeMatch = text.toUpperCase().match(/(?:^|[^A-Z0-9])SB[\s-]?([2-9A-HJ-NP-Z]{5})(?![A-Z0-9])/);
  var code = codeMatch ? 'SB-' + codeMatch[1] : '';
  var m, txn, note;

  if (/venmo\.com/i.test(from)) {
    m = subj.match(/^(.+?) paid you \$([\d,]+\.\d{2})$/);
    if (!m) return null;
    txn = text.match(/Transaction ID\W*(\d{10,})/);
    // The note sits between the last "paid you $X" and "See transaction".
    note = '';
    var end = text.indexOf('See transaction');
    if (end > 0) {
      var before = text.slice(0, end);
      var parts = before.split(/paid you \$\s*[\d,]+\s*\.\s*\d{2}/);
      if (parts.length > 1) note = parts[parts.length - 1].trim();
    }
    return { source: 'venmo', name: m[1].trim(), amount: toAmount(m[2]), note: note.slice(0, 300), code: code, txnId: txn ? txn[1] : '' };
  }

  if (/paypal\.com/i.test(from)) {
    m = subj.match(/^(.+?) sent you \$([\d,]+\.\d{2}) USD$/);
    if (!m) return null;
    txn = text.match(/Transaction ID\W*([A-Z0-9]{12,})/);
    note = '';
    var start = text.lastIndexOf('Note from ');
    var stop = text.indexOf('Transaction date', start);
    if (start >= 0 && stop > start) {
      note = text.slice(start + 'Note from '.length, stop).trim();
      var name = m[1].trim();
      if (note.toLowerCase().indexOf(name.toLowerCase()) === 0) note = note.slice(name.length).trim();
    }
    return { source: 'paypal', name: m[1].trim(), amount: toAmount(m[2]), note: note.slice(0, 300), code: code, txnId: txn ? txn[1] : '' };
  }
  return null;
}

// Gmail's own check that the email really came from Venmo or PayPal (not a look-alike).
function reallyFrom(authResults, domain) {
  var text = String(authResults || '').toLowerCase();
  return text.indexOf('dkim=pass') >= 0 && text.indexOf(domain) >= 0;
}

// ---- Gmail side ----

function getLabel(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function checkPayments() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('POOL_URL');
  var secret = props.getProperty('POOL_SECRET');
  if (!url || !secret) throw new Error('Set POOL_URL and POOL_SECRET under Project Settings > Script Properties.');
  var seen = getLabel(SEEN_LABEL);
  var unreadable = getLabel(UNREADABLE_LABEL);

  GmailApp.search(QUERY, 0, 30).forEach(function (thread) {
    var allSent = true;
    thread.getMessages().forEach(function (msg) {
      var from = msg.getFrom();
      var domain = /venmo\.com/i.test(from) ? 'venmo.com' : 'paypal.com';
      var payment = reallyFrom(msg.getHeader('Authentication-Results'), domain)
        ? parsePaymentEmail(from, msg.getSubject(), msg.getPlainBody())
        : null;
      if (!payment || !payment.amount || !payment.txnId) {
        thread.addLabel(unreadable);
        return;
      }
      var res = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-pool-secret': secret },
        payload: JSON.stringify(payment),
        muteHttpExceptions: true
      });
      var status = res.getResponseCode();
      // 400 means the site read it and won't take it; anything else is tried again next time.
      if (status === 400) thread.addLabel(unreadable);
      else if (status !== 200) { allSent = false; console.log('Pool site answered ' + status); }
    });
    if (allSent) thread.addLabel(seen);
  });
}

// Run this once: it starts the 5-minute check.
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'checkPayments') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('checkPayments').timeBased().everyMinutes(5).create();
  checkPayments();
}
