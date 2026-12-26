import { PERIODS, PERIOD_LABELS, squareNumbers, isRevealed } from '../utils/pool';

// One person's squares in every grid, with each period's numbers once they're out.
// Tapping a square jumps to its grid. `leaders` marks a square that's winning right now.
export default function PersonSquares({ person, grids, currentGridId, selectGrid, topTeam, sideTeam, leaders }) {
  if (person.squares.length === 0) return <p className="mt-2 text-sm font-bold text-slate-500">No squares under this name yet.</p>;
  return (
    <>
      <ul className="mt-2 space-y-1.5">
        {person.squares.map(({ gridId, squareId }) => {
          const numbers = squareNumbers(grids[gridId], squareId);
          const leader = leaders?.[gridId];
          const leading = leader && leader.squareId === squareId;
          return (
            <li key={`${gridId}-${squareId}`}>
              <button
                onClick={() => selectGrid(gridId)}
                className={`w-full text-left rounded-xl border-2 px-3 py-2 ${leading ? 'border-red-500 bg-red-50' : gridId === currentGridId ? 'border-blue-500 bg-blue-50' : 'border-slate-100 bg-slate-50'}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase text-navy">{grids[gridId].name} · #{squareId + 1}</span>
                  {leading && <span className="text-[10px] font-black uppercase tracking-widest text-red-600">Leading {PERIOD_LABELS[leader.period]}</span>}
                </span>
                {numbers ? (
                  <span className="mt-1 grid grid-cols-4 gap-1 text-center">
                    {PERIODS.map(p => (
                      <span key={p} className={`rounded-lg border py-0.5 ${leading && leader.period === p ? 'bg-red-500 border-red-600 text-white' : 'bg-white border-slate-200 text-navy'}`}>
                        <span className={`block text-[9px] font-black uppercase ${leading && leader.period === p ? 'text-white' : 'text-slate-500'}`}>{PERIOD_LABELS[p]}</span>
                        <span className="block text-xs font-black">{numbers[p].top}–{numbers[p].side}</span>
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="block text-[11px] font-bold text-slate-500">Numbers not drawn yet</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {person.squares.some(s => isRevealed(grids[s.gridId])) && (
        <p className="mt-1 text-[10px] font-bold text-slate-400">Numbers read {topTeam.name}–{sideTeam.name}.</p>
      )}
    </>
  );
}
