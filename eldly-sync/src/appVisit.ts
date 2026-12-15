import { claimPresentation } from './presentationClaims';
import { scopeEpoch, scopedKey } from './accountScope';
import { trackingStreak } from '../shared/streak';
import { localDay } from './engine';
import { load, persist } from './storage';

/** A separate per-day record syncs across devices without logging a habit. */
export function recordAppVisit(day = localDay()) {
  const data = load();
  if (data.mapping?.visits?.[day]) return;
  persist({ ...data, mapping: { ...(data.mapping || { version: 1, entries: {} }), visits: { ...data.mapping?.visits, [day]: true } } });
}

/** Claim the daily animation after the visit is persisted, including on initial mount. */
export async function claimVisitCelebration(day = localDay()) {
  const key = scopedKey('streak-celebrated-' + day);
  const streak = trackingStreak(load().mapping, day);
  if (!streak.trackedToday || streak.streak < 1) return null;
  const alreadyShown=localStorage.getItem(key)==='1';
  const epoch=scopeEpoch();
  const claimed=await claimPresentation('streak:'+day);
  if(epoch!==scopeEpoch())return null;
  localStorage.setItem(key, '1');
  if(!claimed || alreadyShown)return null;
  return { from: streak.streak - 1, to: streak.streak };
}
