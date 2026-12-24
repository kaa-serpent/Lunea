import { useEffect, useState } from 'react';
import { localToday } from '../../contracts';

/** An installed app stays open for days: the current day must follow the clock, not the opening. */
export function useToday() {
  const [today, setToday] = useState(localToday());
  useEffect(() => {
    const update = () => setToday(localToday());
    const timer = setInterval(update, 30_000);
    document.addEventListener('visibilitychange', update);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, []);
  return today;
}
