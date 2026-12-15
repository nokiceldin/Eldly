import { useEffect, useState } from 'react';
import { recordAppVisit, claimVisitCelebration } from './appVisit';
import { STREAK_CELEBRATION_MS } from './components/StreakCelebration';
import { localDay } from './engine';

export function useAppVisits() {
  const [celebration, setCelebration] = useState<{from:number;to:number}|null>(null);
  useEffect(() => {
    let recordedDay = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending=false, alive=true;
    const visit = async () => {
      if (document.visibilityState !== 'visible') return;
      const day = localDay();
      if (day === recordedDay || pending) return;
      pending=true;
      try {
        recordAppVisit(day);
        const next = await claimVisitCelebration(day);
        if (next && alive && day===localDay()) setCelebration(next);
        recordedDay = day;
      } catch { /* Existing storage errors stay visible in the app. Retry on the next interaction. */ } finally { pending=false; }
    };
    timer = setTimeout(visit, 0);
    window.addEventListener('focus', visit);
    window.addEventListener('pointerdown', visit, { passive: true });
    window.addEventListener('keydown', visit);
    document.addEventListener('visibilitychange', visit);
    return () => {
      alive=false;
      clearTimeout(timer);
      window.removeEventListener('focus', visit);
      window.removeEventListener('pointerdown', visit);
      window.removeEventListener('keydown', visit);
      document.removeEventListener('visibilitychange', visit);
    };
  }, []);
  useEffect(() => {
    if (!celebration) return;
    const timer = setTimeout(() => setCelebration(null), STREAK_CELEBRATION_MS);
    return () => clearTimeout(timer);
  }, [celebration]);
  return { celebration, dismissCelebration: () => setCelebration(null) };
}
