import { Search, Trophy, UserPlus } from 'lucide-react';
import { formatMoney } from '../utils/pool';
import PersonSquares from './PersonSquares';

export default function SquareFinder({ query, setQuery, matches, grids, currentGridId, selectGrid, topTeam, sideTeam, leaders, savedKeys, rememberPerson, canRemember }) {
  return (
    <section className="bg-white rounded-3xl shadow-lg border-2 border-slate-100 p-4 sm:p-5">
      <label htmlFor="finder" className="block text-[11px] font-black uppercase tracking-widest text-slate-500 mb-2">Find my squares</label>
      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          id="finder"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type your name"
          autoComplete="name"
          className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl pl-10 pr-4 py-3 font-bold focus:border-navy focus:bg-white outline-none"
        />
      </div>

      {query.trim().length >= 2 && matches.length === 0 && (
        <p className="mt-3 text-sm font-bold text-slate-500">No squares under that name yet.</p>
      )}

      {matches.map(person => {
        const saved = savedKeys.includes(person.key);
        return (
          <div key={person.key} className="mt-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="font-black text-navy flex items-center gap-2 flex-wrap min-w-0">
                {person.displayName}
                <span className="text-xs font-bold text-slate-500">{person.squares.length} square{person.squares.length === 1 ? '' : 's'}</span>
                {person.winnings > 0 && <span className="text-xs font-black bg-gold text-navy rounded-full px-2 py-0.5 flex items-center gap-1"><Trophy size={11} /> {formatMoney(person.winnings)}</span>}
              </p>
              {saved ? (
                <span className="text-[10px] font-black uppercase tracking-widest text-blue-600">In your squares</span>
              ) : canRemember && (
                <button onClick={() => rememberPerson(person.displayName)} className="inline-flex items-center gap-1.5 min-h-10 rounded-xl px-3 bg-navy text-white font-black text-[11px] uppercase tracking-widest hover:bg-navy-light">
                  <UserPlus size={14} /> {savedKeys.length === 0 ? 'This is me' : 'Add to your squares'}
                </button>
              )}
            </div>
            <PersonSquares person={person} grids={grids} currentGridId={currentGridId} selectGrid={selectGrid} topTeam={topTeam} sideTeam={sideTeam} leaders={leaders} />
          </div>
        );
      })}
    </section>
  );
}
