import { PERIOD_NAMES } from '../utils/pool';

// The running score during the game, and who would win the period if it ended now.
// Display only: winners and payouts still come from the recorded scores.
export default function LiveBanner({ live, leader, grid, topTeam, sideTeam }) {
  if (!live || live.state !== 'in') return null;
  return (
    <section role="status" className="bg-white rounded-3xl shadow-lg border-2 border-red-500 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-red-600">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" /> Live · {live.detail || `Q${live.period} ${live.clock}`}
        </p>
        <p className="text-2xl font-black text-navy tabular-nums">
          {topTeam.abbr || topTeam.name} {live.top} <span className="text-slate-300">–</span> {sideTeam.abbr || sideTeam.name} {live.side}
        </p>
      </div>
      {leader && (
        <p className="mt-2 text-sm font-bold text-slate-700">
          If the {PERIOD_NAMES[leader.period].toLowerCase()} ended now, {grid.name} would go to{' '}
          <span className="font-black text-red-600">{leader.name || `square #${leader.squareId + 1} (unsold)`}</span>
          {leader.name ? ` (square #${leader.squareId + 1})` : ''}.
        </p>
      )}
    </section>
  );
}
