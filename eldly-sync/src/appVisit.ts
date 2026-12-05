import { localDay } from './engine';
import { load, persist } from './storage';

/** A separate per-day record syncs across devices without logging a habit. */
export function recordAppVisit(day = localDay()) {
  const data = load();
  if (data.mapping?.visits?.[day]) return;
  persist({ ...data, mapping: { ...(data.mapping || { version: 1, entries: {} }), visits: { ...data.mapping?.visits, [day]: true } } });
}
