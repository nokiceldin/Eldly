import { useEffect } from 'react';
import { recordAppVisit } from './appVisit';
import { localDay } from './engine';

export function useAppVisits() {
  useEffect(() => {
    let recordedDay = '';
    const visit = () => {
      if (document.visibilityState !== 'visible') return;
      const day = localDay();
      if (day === recordedDay) return;
      try { recordAppVisit(day); recordedDay = day; } catch { /* Existing storage errors stay visible in the app. Retry on the next interaction. */ }
    };
    visit();
    window.addEventListener('focus', visit);
    window.addEventListener('pointerdown', visit, { passive: true });
    window.addEventListener('keydown', visit);
    document.addEventListener('visibilitychange', visit);
    return () => {
      window.removeEventListener('focus', visit);
      window.removeEventListener('pointerdown', visit);
      window.removeEventListener('keydown', visit);
      document.removeEventListener('visibilitychange', visit);
    };
  }, []);
}
