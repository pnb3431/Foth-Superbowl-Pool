import { useEffect, useState } from 'react';
import { findSuperBowl, liveGameState } from '../utils/espn';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const LIVE_EVERY = 20 * 1000;      // while the game is being played
const SOON_EVERY = MINUTE;         // in the hour before kickoff
const WAITING_EVERY = 10 * MINUTE; // earlier on game day, or game not on ESPN yet
const OFF_DAY_EVERY = 30 * MINUTE; // not near game day: just watch the calendar

// Only ask ESPN around game day (the date is day-only, so the window is generous).
const nearGameDay = (isoDate) => {
  const start = new Date(`${isoDate}T00:00:00`).getTime();
  if (isNaN(start)) return false;
  const now = Date.now();
  return now > start - 24 * HOUR && now < start + 54 * HOUR;
};

/**
 * The live state of the game, straight from ESPN (nothing is saved). Returns null
 * until there is something to show. Checks every 20 seconds during the game, rarely
 * before it, stops once it is over, and waits while the tab is in the background.
 */
export function useLiveGame(game, enabled) {
  const [snap, setSnap] = useState({ key: null, value: null });
  const date = game?.date;
  const top = game?.top;
  const side = game?.side;
  const key = enabled && date && top && side ? `${date}/${top}/${side}` : null;

  useEffect(() => {
    if (!key) return;
    let stopped = false;
    let running = false;
    let timer = null;

    const check = async () => {
      if (!nearGameDay(date)) return OFF_DAY_EVERY;
      const found = await findSuperBowl(date, top, side);
      if (stopped) return null;
      const live = found ? liveGameState(found, top, side) : null;
      if (!live) return WAITING_EVERY;
      setSnap({ key, value: live });
      if (live.state === 'post') return null; // over: nothing more to watch
      if (live.state === 'in') return LIVE_EVERY;
      const untilKickoff = live.kickoff ? new Date(live.kickoff).getTime() - Date.now() : 0;
      return untilKickoff > HOUR ? WAITING_EVERY : SOON_EVERY;
    };

    const tick = async () => {
      if (running || stopped) return;
      clearTimeout(timer);
      if (document.hidden) return; // picked up again when the tab comes back
      running = true;
      let delay = MINUTE;
      try {
        delay = await check();
      } catch (err) {
        console.error('Live score check failed:', err);
      }
      running = false;
      if (delay === null) stopped = true;
      else if (!stopped) timer = setTimeout(tick, delay);
    };

    const onVisible = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', onVisible);
    tick();

    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [key, date, top, side]);

  return snap.key === key ? snap.value : null;
}
