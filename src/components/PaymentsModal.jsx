import { useState } from 'react';
import { X, Inbox } from 'lucide-react';
import { formatMoney } from '../utils/pool';

const when = (ms) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const smallButton = 'shrink-0 min-h-10 rounded-xl px-3 font-black text-[11px] uppercase tracking-widest disabled:opacity-50';

// Commissioner only: Venmo and PayPal payments read from the commissioner's email.
// Ones with a code mark squares paid by themselves; the rest wait here.
export default function PaymentsModal({ payments, grids, gridIds, squaresByGrid, onClose, confirmPayment, dismissPayment }) {
  const [busy, setBusy] = useState(null);
  const run = async (id, fn) => { setBusy(id); await fn(); setBusy(null); };

  const newest = (a, b) => b.receivedAt - a.receivedAt;
  const toConfirm = payments.filter(p => p.status === 'confirm').sort(newest);
  const unmatched = payments.filter(p => p.status === 'unmatched').sort(newest);
  const done = payments.filter(p => p.status === 'matched').sort((a, b) => (b.settledAt || b.receivedAt) - (a.settledAt || a.receivedAt));

  const squaresLine = (p) => gridIds
    .map(id => ({ id, list: (p.squares || []).filter(s => s.gridId === id) }))
    .filter(g => g.list.length > 0)
    .map(g => `${grids[g.id].name} ${g.list.map(s => `#${s.squareId + 1}`).join(', ')}`)
    .join(' · ');
  const stillUnpaid = (p) => (p.squares || []).length > 0 && p.squares.every(s => {
    const square = squaresByGrid[s.gridId]?.[s.squareId];
    return square?.name && !square.paid;
  });

  const head = (p) => (
    <>
      <span className="block font-black text-navy">{p.name} · {formatMoney(p.amount)}</span>
      <span className="block text-xs font-bold text-slate-500">{p.method} · {when(p.receivedAt)}{p.note ? ` · “${p.note}”` : ''}</span>
    </>
  );

  return (
    <div className="fixed inset-0 bg-navy/90 backdrop-blur flex items-end sm:items-center justify-center sm:p-4 z-[100]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Payments" className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="bg-navy text-white px-6 py-5 relative text-center rounded-t-3xl">
          <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 p-2 text-silver hover:text-white"><X size={18} /></button>
          <h3 className="text-2xl font-black italic tracking-tight flex items-center justify-center gap-2"><Inbox size={24} className="text-gold" /> Payments</h3>
          <p className="text-silver text-xs mt-1 uppercase font-black tracking-widest">From your Venmo and PayPal emails</p>
        </div>

        <div className="p-4 sm:p-6 space-y-6">
          {payments.length === 0 && (
            <p className="text-sm font-bold text-slate-500">No Venmo or PayPal payments have come in for this pool yet.</p>
          )}

          {toConfirm.length > 0 && (
            <section>
              <h4 className="text-xs font-black uppercase tracking-widest text-navy">Needs your OK</h4>
              <ul className="mt-2 divide-y divide-slate-100">
                {toConfirm.map(p => {
                  const ok = stillUnpaid(p);
                  return (
                    <li key={p.id} className="py-3 space-y-2">
                      <div>
                        {head(p)}
                        <span className="block text-xs font-bold text-slate-700">No code. Fits {p.tabName}: {squaresLine(p)}</span>
                        {!ok && <span className="block text-xs font-bold text-amber-700">Those squares have changed since, so this can&apos;t be marked from here.</span>}
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => run(p.id, () => confirmPayment(p))} disabled={!ok || busy === p.id} className={`${smallButton} bg-green-600 text-white`}>Mark paid</button>
                        <button onClick={() => run(p.id, () => dismissPayment(p))} disabled={busy === p.id} className={`${smallButton} bg-white border-2 border-slate-200 text-navy`}>Not for the pool</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {unmatched.length > 0 && (
            <section>
              <h4 className="text-xs font-black uppercase tracking-widest text-navy">Couldn&apos;t match</h4>
              <ul className="mt-2 divide-y divide-slate-100">
                {unmatched.map(p => (
                  <li key={p.id} className="py-3 flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      {head(p)}
                      <span className="block text-xs font-bold text-amber-700">{p.reason}</span>
                    </span>
                    <button onClick={() => run(p.id, () => dismissPayment(p))} disabled={busy === p.id} className={`${smallButton} bg-white border-2 border-slate-200 text-navy`}>Done</button>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] font-bold text-slate-500">Nothing was marked. Tap the person&apos;s square on the grid to mark it paid, then press Done here.</p>
            </section>
          )}

          {done.length > 0 && (
            <section>
              <div className="flex items-baseline justify-between gap-2">
                <h4 className="text-xs font-black uppercase tracking-widest text-navy">Marked paid</h4>
                <span className="text-xl font-black text-navy tabular-nums">{formatMoney(done.reduce((sum, p) => sum + (Number(p.amount) || 0), 0))}</span>
              </div>
              <ul className="mt-2 divide-y divide-slate-100">
                {done.map(p => (
                  <li key={p.id} className="py-2">
                    {head(p)}
                    <span className="block text-xs font-bold text-green-700">{p.tabName}: {squaresLine(p)} · {p.settledBy === 'auto' ? 'by itself' : 'you OK’d it'}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
