import { PERIODS, PERIOD_LABELS, PERIOD_NAMES, periodHasScore, formatMoney } from '../utils/pool';

// One grid on one letter page, for watching the game with. Its own black-and-white
// layout (not a copy of the screen): full names, all four sets of numbers, and a box per
// period to write in the score and winner. Only shows when printing.
export default function PrintSheet({ year, grid, squares, revealed, scores, results, topTeam, sideTeam }) {
  const cell = 'border border-black';
  return (
    <div className="print-sheet hidden print:block text-black bg-white">
      <div className="flex items-baseline justify-between gap-4 border-b-2 border-black pb-1">
        <h1 className="text-xl font-black uppercase tracking-wide">Foth Super Bowl Pool {year} · {grid.name}</h1>
        <p className="text-sm font-bold">{formatMoney(grid.price)} a square</p>
      </div>
      <p className="mt-1 text-[11px] font-bold">
        {topTeam.name} across the top, {sideTeam.name} down the side. Each period has its own numbers: use the row and column marked Q1 for the 1st quarter, and so on.
        {!revealed && ' Numbers are not drawn yet.'}
      </p>

      <table className="mt-2 w-full border-collapse table-fixed text-center">
        <colgroup>
          {PERIODS.map(p => <col key={p} style={{ width: '3.6%' }} />)}
          {Array.from({ length: 10 }).map((_, i) => <col key={i} />)}
        </colgroup>
        <thead>
          <tr>
            <th colSpan={PERIODS.length} />
            <th colSpan={10} className={`${cell} py-0.5 text-sm font-black uppercase tracking-[0.3em]`}>{topTeam.name}</th>
          </tr>
          {PERIODS.map((p, i) => (
            <tr key={p}>
              {i === 0 && <th colSpan={PERIODS.length - 1} rowSpan={PERIODS.length - 1} />}
              {i === PERIODS.length - 1 && PERIODS.slice(0, -1).map(q => <th key={q} className="text-[8px] font-black">{PERIOD_LABELS[q]}</th>)}
              <th className="text-[8px] font-black">{p === 'final' ? 'F' : PERIOD_LABELS[p]}</th>
              {Array.from({ length: 10 }).map((_, col) => (
                <th key={col} className={`${cell} h-5 text-xs font-black bg-neutral-200`}>{revealed ? grid.numbers[p].top[col] : ''}</th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {Array.from({ length: 10 }).map((_, row) => (
            <tr key={row}>
              {PERIODS.map(p => (
                <th key={p} className={`${cell} text-xs font-black bg-neutral-200`}>{revealed ? grid.numbers[p].side[row] : ''}</th>
              ))}
              {Array.from({ length: 10 }).map((_, col) => {
                const name = squares[row * 10 + col]?.name;
                return (
                  <td key={col} className={`${cell} h-[0.62in] p-0.5 align-middle overflow-hidden`}>
                    <span className="block text-[8px] leading-tight font-bold break-words">{name || ''}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {PERIODS.map(p => {
          const r = results.periods[p];
          const scored = periodHasScore(scores[p]);
          return (
            <div key={p} className="border-2 border-black p-1.5 text-[10px] leading-snug">
              <p className="font-black uppercase">{PERIOD_NAMES[p]}{revealed && r.amount > 0 ? ` · ${formatMoney(r.amount)}` : ''}</p>
              <p className="mt-2">{topTeam.abbr || topTeam.name}: {scored ? scores[p].top : '______'}&nbsp;&nbsp;{sideTeam.abbr || sideTeam.name}: {scored ? scores[p].side : '______'}</p>
              <p className="mt-2">Winner: {r.status === 'won' ? r.name : '________________'}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-[9px]">The Final includes overtime. An unsold square&apos;s money rolls to the next period.</p>
    </div>
  );
}
