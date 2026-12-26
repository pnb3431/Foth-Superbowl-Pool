import { CheckCircle, Copy } from 'lucide-react';
import { formatMoney, payHandle } from '../utils/pool';
import { venmoPayLink, paypalPayLink } from '../utils/payments';

// The pay screen for the squares claimed on this phone or computer: one total and one
// code per email. Paying by Venmo or PayPal with the code marks the squares paid by itself.
export default function TabCard({ tabs, grids, gridIds, paymentLinks, copyText }) {
  const venmo = payHandle(paymentLinks.venmo);
  const paypal = payHandle(paymentLinks.paypal);
  const { zelle } = paymentLinks;

  return (
    <>
      {tabs.map(tab => {
        const byGrid = gridIds
          .map(id => ({ id, squares: tab.squares.filter(s => s.gridId === id) }))
          .filter(g => g.squares.length > 0);
        const names = [...new Set(tab.squares.map(s => s.name))];
        const list = (
          <ul className="text-sm font-bold text-slate-600 space-y-0.5">
            {byGrid.map(g => (
              <li key={g.id} className="flex justify-between gap-3">
                <span className="min-w-0">{grids[g.id].name} · {g.squares.map(s => `#${s.squareId + 1}`).join(', ')}</span>
                <span className="tabular-nums shrink-0">{formatMoney(g.squares.reduce((sum, s) => sum + s.price, 0))}</span>
              </li>
            ))}
          </ul>
        );

        if (tab.owed === 0) {
          return (
            <section key={tab.email} className="bg-white p-5 rounded-3xl shadow-lg border-l-8 border-green-600 space-y-2">
              <h3 className="text-lg font-black text-green-700 uppercase italic flex items-center gap-2"><CheckCircle size={22} /> You&apos;re all paid</h3>
              {names.length > 1 && <p className="text-xs font-bold text-slate-500">{names.join(' · ')}</p>}
              {list}
            </section>
          );
        }

        return (
          <section key={tab.email} className="bg-white p-5 rounded-3xl shadow-lg border-l-8 border-navy space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-500">You owe</h3>
                <p className="text-4xl font-black text-navy tabular-nums leading-none mt-1">{formatMoney(tab.owed)}</p>
              </div>
              <button onClick={() => copyText(tab.code, 'Code copied')} className="shrink-0 min-h-11 rounded-xl border-2 border-dashed border-slate-300 px-3 text-left">
                <span className="block text-[10px] font-black uppercase tracking-widest text-slate-500">Your code</span>
                <span className="flex items-center gap-1.5 font-black text-navy tabular-nums">{tab.code} <Copy size={14} className="text-slate-400" /></span>
              </button>
            </div>
            {names.length > 1 && <p className="text-xs font-bold text-slate-500">{names.join(' · ')}</p>}
            {list}
            {tab.owed < tab.total && <p className="text-xs font-bold text-green-700">{formatMoney(tab.total - tab.owed)} already paid.</p>}
            <div className="flex flex-wrap gap-2">
              {venmo && <a href={venmoPayLink(venmo, tab.owed, tab.code)} target="_blank" rel="noreferrer" className="flex-1 min-w-[9rem] min-h-12 inline-flex items-center justify-center bg-[#008CFF] text-white px-5 rounded-xl font-black text-xs uppercase tracking-widest shadow-md">Pay {formatMoney(tab.owed)} with Venmo</a>}
              {paypal && <a href={paypalPayLink(paypal, tab.owed)} target="_blank" rel="noreferrer" className="flex-1 min-w-[9rem] min-h-12 inline-flex items-center justify-center bg-white border-2 border-[#003087] text-[#003087] px-5 rounded-xl font-black text-xs uppercase tracking-widest">PayPal</a>}
            </div>
            <p className="text-xs font-bold text-slate-500">
              Pay with your code and your squares turn paid within a few minutes.
              {venmo && ' Venmo fills it in.'}
              {paypal && ' On PayPal, paste it in the note.'}
              <span className="block mt-1">{zelle ? `Zelle (${zelle}) or cash: the commissioner marks you paid.` : 'Cash: the commissioner marks you paid.'}</span>
            </p>
          </section>
        );
      })}
    </>
  );
}
