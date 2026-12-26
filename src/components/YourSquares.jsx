import { useState } from 'react';
import { Trophy, ChevronDown, ChevronUp } from 'lucide-react';
import { PERIOD_LABELS, formatMoney } from '../utils/pool';
import PersonSquares from './PersonSquares';

// The people this phone or computer remembers (kept in the browser only, never in the
// database): one line each, tap to see their squares and numbers in every grid.
export default function YourSquares({ people, grids, gridIds, currentGridId, selectGrid, topTeam, sideTeam, leaders, forgetPerson }) {
  const [openKey, setOpenKey] = useState(null);
  const [editing, setEditing] = useState(false);
  if (people.length === 0) return null;

  return (
    <section className="bg-white rounded-3xl shadow-lg border-2 border-blue-200 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">Your squares</h2>
        <button onClick={() => setEditing(e => !e)} className="text-[11px] font-black uppercase tracking-widest text-blue-600 underline min-h-8 px-1">{editing ? 'Done' : 'Edit'}</button>
      </div>
      <ul className="divide-y divide-slate-100">
        {people.map(person => {
          const open = openKey === person.key;
          const leadingIn = gridIds.filter(id => leaders[id] && person.squares.some(s => s.gridId === id && s.squareId === leaders[id].squareId));
          return (
            <li key={person.key} className="py-1.5">
              <div className="flex items-center gap-2">
                <button onClick={() => setOpenKey(open ? null : person.key)} aria-expanded={open} className="flex-1 min-w-0 min-h-11 py-1 text-left">
                  <span className="flex items-center gap-2">
                    <span className="font-black text-navy truncate">{person.displayName}</span>
                    {leadingIn.length > 0 && <span className="text-[10px] font-black uppercase tracking-widest bg-red-500 text-white rounded-full px-2 py-0.5 shrink-0">Leading {PERIOD_LABELS[leaders[leadingIn[0]].period]}</span>}
                    {person.winnings > 0 && <span className="text-xs font-black bg-gold text-navy rounded-full px-2 py-0.5 flex items-center gap-1 shrink-0"><Trophy size={11} /> {formatMoney(person.winnings)}</span>}
                    <span className="ml-auto text-slate-400 shrink-0">{open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</span>
                  </span>
                  <span className="block text-xs font-bold text-slate-500">
                    {gridIds.map(id => ({ id, n: person.squares.filter(s => s.gridId === id).length })).filter(g => g.n > 0).map(g => `${grids[g.id].name} ×${g.n}`).join(' · ') || 'No squares yet'}
                  </span>
                </button>
                {editing && <button onClick={() => forgetPerson(person.key)} className="shrink-0 min-h-10 px-3 rounded-xl border-2 border-red-200 text-red-600 font-black text-[11px] uppercase tracking-widest">Remove</button>}
              </div>
              {open && <PersonSquares person={person} grids={grids} currentGridId={currentGridId} selectGrid={selectGrid} topTeam={topTeam} sideTeam={sideTeam} leaders={leaders} />}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[10px] font-bold text-slate-400">Remembered on this phone or computer only.</p>
    </section>
  );
}
