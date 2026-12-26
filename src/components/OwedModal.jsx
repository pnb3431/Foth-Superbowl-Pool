import { useState } from 'react';
import { X, Copy, HandCoins } from 'lucide-react';
import { PERIOD_LABELS, formatMoney } from '../utils/pool';

const METHOD_LABELS = { venmo: 'Venmo', paypal: 'PayPal', zelle: 'Zelle', cash: 'Cash' };
const methodLabel = (m) => METHOD_LABELS[String(m).toLowerCase()] || m;

// Commissioner only: who still owes for squares, and which winners haven't been paid,
// across every grid. "Mark paid" is the same record as the Paid button under each grid's winners.
export default function OwedModal({ owed, grids, gridIds, onClose, setWinsPaidOut, copyText }) {
  // Winners marked paid while this window is open stay listed (with Undo) until it closes.
  const [justPaid, setJustPaid] = useState({});
  const [busy, setBusy] = useState(null);

  const youOwe = [
    ...owed.youOwe.filter(p => !justPaid[p.key]),
    ...Object.values(justPaid)
  ].sort((a, b) => a.name.localeCompare(b.name));
  const youOweTotal = owed.youOwe.filter(p => !justPaid[p.key]).reduce((sum, p) => sum + p.amount, 0);
  const unpaidEmails = [...new Set(owed.owedToYou.flatMap(p => p.emails))];

  const mark = async (person, paid) => {
    setBusy(person.key);
    const ok = await setWinsPaidOut(person.wins, paid);
    setBusy(null);
    if (!ok) return;
    setJustPaid(prev => {
      const next = { ...prev };
      if (paid) next[person.key] = person; else delete next[person.key];
      return next;
    });
  };

  return (
    <div className="fixed inset-0 bg-navy/90 backdrop-blur flex items-end sm:items-center justify-center sm:p-4 z-[100]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Who owes what" className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="bg-navy text-white px-6 py-5 relative text-center rounded-t-3xl">
          <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 p-2 text-silver hover:text-white"><X size={18} /></button>
          <h3 className="text-2xl font-black italic tracking-tight flex items-center justify-center gap-2"><HandCoins size={24} className="text-gold" /> Who owes what</h3>
          <p className="text-silver text-xs mt-1 uppercase font-black tracking-widest">All grids</p>
        </div>

        <div className="p-4 sm:p-6 space-y-6">
          <section>
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-widest text-navy">Owed to you</h4>
              <span className="text-xl font-black text-navy">{formatMoney(owed.owedToYouTotal)}</span>
            </div>
            {owed.owedToYou.length === 0 ? (
              <p className="mt-2 text-sm font-bold text-slate-500">Every taken square is marked paid.</p>
            ) : (
              <>
                <ul className="mt-2 divide-y divide-slate-100">
                  {owed.owedToYou.map(p => (
                    <li key={p.key} className="py-2 flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block font-black text-navy">{p.name}</span>
                        <span className="block text-xs font-bold text-slate-500">
                          {gridIds.filter(id => p.unpaidByGrid[id]).map(id => `${grids[id].name} ×${p.unpaidByGrid[id]}`).join(' · ')}
                        </span>
                        <span className="block text-xs font-bold text-slate-500 break-all">{p.emails.join(', ') || 'No email'}</span>
                      </span>
                      <span className="font-black text-navy shrink-0">{formatMoney(p.amount)}</span>
                    </li>
                  ))}
                </ul>
                <button onClick={() => copyText(unpaidEmails.join(', '), `Copied ${unpaidEmails.length} email${unpaidEmails.length === 1 ? '' : 's'}`)} className="mt-2 inline-flex items-center gap-1.5 min-h-10 rounded-xl px-3 bg-white border-2 border-slate-200 text-navy font-black text-[11px] uppercase tracking-widest">
                  <Copy size={14} /> Copy these emails
                </button>
              </>
            )}
          </section>

          <section>
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-widest text-navy">You owe</h4>
              <span className="text-xl font-black text-navy">{formatMoney(youOweTotal)}</span>
            </div>
            {youOwe.length === 0 ? (
              <p className="mt-2 text-sm font-bold text-slate-500">No winners waiting to be paid.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {youOwe.map(p => {
                  const paid = Boolean(justPaid[p.key]);
                  return (
                    <li key={p.key} className={`py-2 flex items-start justify-between gap-3 ${paid ? 'opacity-60' : ''}`}>
                      <span className="min-w-0">
                        <span className="block font-black text-navy">{p.name} · {formatMoney(p.amount)}</span>
                        <span className="block text-xs font-bold text-slate-500">
                          {p.wins.map(w => `${grids[w.gridId].name} ${PERIOD_LABELS[w.period]} ${formatMoney(w.amount)}`).join(' · ')}
                        </span>
                        <span className="block text-xs font-bold text-slate-700">
                          {p.methods.length ? `Paid you by ${p.methods.map(methodLabel).join(', ')}` : "Hasn't paid you yet"}
                        </span>
                        <span className="block text-xs font-bold text-slate-500 break-all">{p.emails.join(', ') || 'No email'}</span>
                      </span>
                      <button
                        onClick={() => mark(p, !paid)}
                        disabled={busy === p.key}
                        className={`shrink-0 min-h-10 rounded-xl px-3 font-black text-[11px] uppercase tracking-widest disabled:opacity-50 ${paid ? 'bg-white border-2 border-slate-200 text-navy' : 'bg-green-600 text-white'}`}
                      >
                        {paid ? 'Undo' : 'Mark paid'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
