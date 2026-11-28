import { useEffect, useState } from 'react';
import { toLocalISODate } from '../utils/date';

/** Today's local date (YYYY-MM-DD). Updates at midnight and when the app returns to the foreground. */
export function useToday(): string {
  const [today, setToday] = useState(() => toLocalISODate());

  useEffect(() => {
    const refresh = () => setToday(toLocalISODate());
    let timer: number;
    const scheduleMidnight = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = window.setTimeout(() => {
        refresh();
        scheduleMidnight();
      }, next.getTime() - now.getTime());
    };
    scheduleMidnight();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return today;
}
